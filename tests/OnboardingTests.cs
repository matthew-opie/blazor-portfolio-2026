using System.Net;
using System.Net.Http.Json;
using blazor_portfolio_2026.Models.Onboarding;
using blazor_portfolio_2026.Services;
using Microsoft.JSInterop;
using Xunit;

public sealed class OnboardingTests
{
    [Fact]
    public void DocumentsStayInTheirTenantPartition()
    {
        foreach (var id in Enum.GetValues<TenantId>())
        {
            var folder = $"tenant_{(int)id + 1:D3}";
            Assert.Equal(id, TenantIds.FromFolderId(folder));
            var documents = TenantDocumentCatalog.GetDocuments(id);
            Assert.NotEmpty(documents);
            Assert.All(documents, doc => Assert.StartsWith(folder + "_", doc.DocumentId));
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task SwitchingTenantClearsTheStream(bool switchDuringQuery)
    {
        using var http = new HttpClient(new LocalApi()) { BaseAddress = new Uri("https://mock.invalid/") };
        var config = new ConfigurationBuilder().AddInMemoryCollection().Build();
        config["OnboardingApi:BaseUrl"] = http.BaseAddress.AbsoluteUri;
        var stream = new LocalStream(switchDuringQuery);
        using var state = new OnboardingStateService(new(http, config), new(stream, config));
        await state.InitializeAsync();
        Assert.True(state.IsConnected, state.ConnectionError);
        var query = state.SubmitQueryAsync("test");
        if (switchDuringQuery)
            await stream.Started.Task.WaitAsync(TimeSpan.FromSeconds(3));
        else
            await query.WaitAsync(TimeSpan.FromSeconds(3));
        Assert.Equal("first tenant", state.Messages.Last().Content);
        Assert.Equal(switchDuringQuery, state.Messages.Last().IsStreaming);
        Assert.False(state.Telemetry.IsIdle);

        state.SwitchTenant(TenantId.Tenant002);
        await query.WaitAsync(TimeSpan.FromSeconds(3));
        if (switchDuringQuery)
            Assert.True(stream.Token.IsCancellationRequested);
        await stream.Handler!.HandleToken("late");
        await stream.Handler.HandleTelemetry("{}");
        Assert.Equal(TenantId.Tenant002, state.ActiveTenant?.Id);
        Assert.Equal(ChatRole.System, Assert.Single(state.Messages).Role);
        Assert.True(state.Telemetry.IsIdle);
        Assert.False(state.IsProcessing);
    }

    [Fact]
    public async Task InterruptedStreamReleasesTheChatAndKeepsPartialText()
    {
        using var http = new HttpClient(new LocalApi()) { BaseAddress = new Uri("https://mock.invalid/") };
        var config = new ConfigurationBuilder().AddInMemoryCollection().Build();
        config["OnboardingApi:BaseUrl"] = http.BaseAddress.AbsoluteUri;
        using var state = new OnboardingStateService(new(http, config), new(new LocalStream(false, true), config));
        await state.InitializeAsync();
        await state.SubmitQueryAsync("test").WaitAsync(TimeSpan.FromSeconds(2));
        Assert.False(state.IsProcessing);
        Assert.False(state.Messages.Last().IsStreaming);
        Assert.Equal("first tenant", state.Messages.Last().Content);
        Assert.Contains("error", state.StatusMessage);
        Assert.True(state.CanRetry);
        Assert.Equal(0, state.SavedAnswerCount);
        state.SwitchTenant(TenantId.Tenant002);
        Assert.False(state.CanRetry);
    }

    [Fact]
    public async Task DelayedStatusCannotReplaceNewTenantData()
    {
        var api = new LocalApi();
        using var http = new HttpClient(api) { BaseAddress = new Uri("https://mock.invalid/") };
        var config = new ConfigurationBuilder().AddInMemoryCollection().Build();
        config["OnboardingApi:BaseUrl"] = http.BaseAddress.AbsoluteUri;
        using var state = new OnboardingStateService(new(http, config), new(new LocalStream(false), config));
        await state.InitializeAsync();
        api.Delay = true;
        var refresh = Task.WhenAll(state.RefreshEvalStatusAsync(), state.RefreshIngestStatusAsync());
        state.SwitchTenant(TenantId.Tenant002);
        api.Release.SetResult();
        await refresh.WaitAsync(TimeSpan.FromSeconds(2));
        Assert.Equal("current", state.IngestStatus.Status);
        Assert.Equal("current", state.EvalStatus.Status);
    }

    [Fact]
    public async Task StopKeepsPartialAnswerAndRetryIsScopedToTenant()
    {
        using var http = new HttpClient(new LocalApi()) { BaseAddress = new Uri("https://mock.invalid/") };
        var config = new ConfigurationBuilder().AddInMemoryCollection().Build();
        config["OnboardingApi:BaseUrl"] = http.BaseAddress.AbsoluteUri;
        var stream = new LocalStream(true);
        using var state = new OnboardingStateService(new(http, config), new(stream, config));
        await state.InitializeAsync();
        var query = state.SubmitQueryAsync("question");
        await stream.Started.Task.WaitAsync(TimeSpan.FromSeconds(2));
        state.StopQuery();
        await query.WaitAsync(TimeSpan.FromSeconds(2));
        Assert.True(stream.Aborted);
        Assert.False(state.IsProcessing);
        Assert.False(state.Messages.Last().IsStreaming);
        Assert.Equal("first tenant", state.Messages.Last().Content);
        Assert.True(state.CanRetry);
        Assert.Equal(0, state.SavedAnswerCount);
        await state.RetryAsync().WaitAsync(TimeSpan.FromSeconds(2));
        Assert.Equal(new[] { "question", "question" }, stream.Queries);
        Assert.False(state.CanRetry);
        Assert.Single(state.Messages, m => m.Role == ChatRole.User);
    }

    [Fact]
    public async Task CompletedHistoryIsBoundedAndRequiresExplicitRestore()
    {
        using var http = new HttpClient(new LocalApi()) { BaseAddress = new Uri("https://mock.invalid/") };
        var config = new ConfigurationBuilder().AddInMemoryCollection().Build();
        config["OnboardingApi:BaseUrl"] = http.BaseAddress.AbsoluteUri;
        using var state = new OnboardingStateService(new(http, config), new(new LocalStream(false), config));
        await state.InitializeAsync();
        for (var i = 0; i < 11; i++)
            await state.SubmitQueryAsync($"question {i}");

        Assert.True(state.Messages.Last().ResponseTime >= TimeSpan.Zero);
        state.SwitchTenant(TenantId.Tenant002);
        state.RestoreHistory();
        Assert.Single(state.Messages);
        Assert.Equal(0, state.SavedAnswerCount);
        state.SwitchTenant(TenantId.Tenant001);
        Assert.Single(state.Messages);
        Assert.Equal(10, state.SavedAnswerCount);
        state.RestoreHistory();
        state.RestoreHistory();
        Assert.Equal(21, state.Messages.Count);
        Assert.Equal("question 1", state.Messages[1].Content);
        Assert.Equal("question 10", state.Messages[^2].Content);
        Assert.NotNull(state.Messages.Last().ResponseTime);
        Assert.True(state.Telemetry.IsIdle);
        state.ClearChat();
        Assert.Single(state.Messages);
        Assert.Equal(0, state.SavedAnswerCount);
        state.RestoreHistory();
        Assert.Single(state.Messages);
    }

    private sealed class LocalApi : HttpMessageHandler
    {
        public bool Delay { get; set; }
        public TaskCompletionSource Release { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            var old = request.RequestUri!.AbsolutePath.StartsWith("/tenants/tenant_001/");
            if (Delay && old) await Release.Task.WaitAsync(token);
            object data = request.RequestUri!.AbsolutePath switch
            {
                "/tenants" => new { success = true, tenants = new[] {
                    new { tenantId = "tenant_001" }, new { tenantId = "tenant_002" } } },
                "/health" or "/warm" or "/tenants/tenant_001/ingest-status" or "/tenants/tenant_002/ingest-status"
                    or "/tenants/tenant_001/eval" or "/tenants/tenant_002/eval" => new { success = true, status = old ? "old" : "current" },
                _ => throw new InvalidOperationException("Unexpected mock route")
            };
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(data) };
        }
    }

    private sealed class LocalStream(bool pause, bool interrupted = false) : IJSRuntime
    {
        public bool Aborted { get; private set; }
        public List<string> Queries { get; } = [];
        public TaskCompletionSource Started { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public OnboardingStreamHandler? Handler { get; private set; }
        public CancellationToken Token { get; private set; }

        public ValueTask<T> InvokeAsync<T>(string name, object?[]? args) =>
            InvokeAsync<T>(name, default, args);

        public async ValueTask<T> InvokeAsync<T>(string name, CancellationToken token, object?[]? args)
        {
            token.ThrowIfCancellationRequested();
            if (name == "onboardingStream.abort")
            {
                Aborted = true;
                return default!;
            }
            Queries.Add((string)args![2]!);
            Assert.Equal("onboardingStream.streamQuery", name);
            Assert.Equal("tenant_001", args![1]);
            var handler = Assert.IsType<DotNetObjectReference<OnboardingStreamHandler>>(args[3]).Value;
            Handler = handler;
            await handler.HandleToken("first ");
            await handler.HandleToken("tenant");
            await handler.HandleTelemetry("{}");
            if (pause && Queries.Count == 1)
            {
                Token = token;
                Started.SetResult();
                await Task.Delay(Timeout.Infinite, token);
            }
            if (!interrupted) await handler.HandleDone();
            return default!;
        }
    }
}
