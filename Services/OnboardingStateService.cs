using System.Diagnostics;
using System.Text;
using blazor_portfolio_2026.Models.Onboarding;
using Microsoft.JSInterop;

namespace blazor_portfolio_2026.Services;

/// <summary>
/// Scoped state container for the live onboarding RAG dashboard.
/// </summary>
public sealed class OnboardingStateService(OnboardingApiClient apiClient, OnboardingStreamClient streamClient) : IDisposable
{
    private static readonly IReadOnlyList<string> SampleQueries =
    [
        "What is the maximum position size limit?",
        "Who is the designated compliance officer?",
        "Is AAPL a restricted ticker?"
    ];

    private static readonly TelemetrySnapshot IdleTelemetry = new(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, false, IsIdle: true);
    private static readonly IngestStatusSnapshot UnknownIngestStatus = new("unknown", null, null, null, null, null);
    private static readonly EvalStatusSnapshot UnknownEvalStatus = new("unknown", null, null, null, null);

    private CancellationTokenSource? _pipelineCts;
    private DotNetObjectReference<OnboardingStreamHandler>? _streamHandlerRef;
    private bool _initialized;
    private int _tenantVersion;
    private readonly object _streamGate = new();
    private string _streamedText = string.Empty;
    private IReadOnlyList<RetrievedChunk>? _streamedContexts;
    private readonly List<McpToolLogEntry> _streamToolLogs = [];

    public IReadOnlyList<TenantProfile> Tenants { get; private set; } = [];

    public TenantProfile? ActiveTenant { get; private set; }

    public IngestStatusSnapshot IngestStatus { get; private set; } = UnknownIngestStatus;

    public EvalStatusSnapshot EvalStatus { get; private set; } = UnknownEvalStatus;

    public IReadOnlyList<ChatMessage> Messages { get; private set; } = [];

    public IReadOnlyList<McpToolLogEntry> ToolLogs { get; private set; } = [];

    public TelemetrySnapshot Telemetry { get; private set; } = IdleTelemetry;

    private const int HistoryLimit = 10;
    private readonly Dictionary<TenantId, Queue<(ChatMessage Question, ChatMessage Answer)>> _history = [];

    public int SavedAnswerCount => ActiveTenant is { } tenant
        ? _history.GetValueOrDefault(tenant.Id)?.Count ?? 0 : 0;

    public bool CanRetry { get; private set; }

    public bool IsProcessing { get; private set; }

    public bool IsInitializing { get; private set; }

    public bool IsConnected { get; private set; }

    public string? ConnectionError { get; private set; }

    public string? StatusMessage { get; private set; }

    public IReadOnlyList<string> SuggestedQueries => SampleQueries;

    public event Action? OnChange;

    public async Task InitializeAsync(CancellationToken cancellationToken = default)
    {
        if (_initialized)
        {
            return;
        }

        IsInitializing = true;
        ConnectionError = null;
        Notify();

        try
        {
            if (!apiClient.IsConfigured)
            {
                ConnectionError = "Copy .env.example to .env and set ONBOARDING_API_BASE_URL, then rebuild.";
                return;
            }

            var healthTask = apiClient.VerifyConnectionAsync(cancellationToken);
            var tenantsTask = apiClient.GetTenantsAsync(cancellationToken);
            var warmTask = apiClient.WarmAsync(cancellationToken);

            await Task.WhenAll(healthTask, tenantsTask, warmTask);
            Tenants = await tenantsTask;

            if (Tenants.Count == 0)
            {
                ConnectionError = "Onboarding API returned no tenants.";
                return;
            }

            IsConnected = true;
            SwitchTenant(Tenants[0].Id);
        }
        catch (Exception ex)
        {
            ConnectionError = ex.Message;
        }
        finally
        {
            IsInitializing = false;
            _initialized = true;
            Notify();
        }
    }

    public void SwitchTenant(TenantId tenantId)
    {
        if (!IsConnected)
        {
            return;
        }

        var tenant = Tenants.FirstOrDefault(t => t.Id == tenantId);
        if (tenant is null)
        {
            return;
        }

        CancelPipeline();

        CanRetry = false;
        _tenantVersion++;
        ActiveTenant = tenant;
        Messages =
        [
            new ChatMessage(
                ChatRole.System,
                $"Ask a question about policies for {tenant.DisplayId}, or try a sample below.")
        ];
        ToolLogs = [];
        Telemetry = IdleTelemetry;
        IsProcessing = false;
        StatusMessage = $"Active tenant: {tenant.DisplayId}";
        IngestStatus = UnknownIngestStatus;
        EvalStatus = UnknownEvalStatus;

        Notify();
        _ = RefreshIngestStatusAsync();
        _ = RefreshEvalStatusAsync();
    }

    public async Task RefreshEvalStatusAsync(CancellationToken cancellationToken = default)
    {
        if (!IsConnected || ActiveTenant is null)
        {
            return;
        }

        var version = _tenantVersion;
        EvalStatusSnapshot result;
        try
        {
            result = await apiClient.GetEvalStatusAsync(ActiveTenant.Id, cancellationToken);
        }
        catch
        {
            result = UnknownEvalStatus;
        }

        if (version != _tenantVersion || cancellationToken.IsCancellationRequested) return;
        EvalStatus = result;
        Notify();
    }

    public string FormatEvalHint()
    {
        if (EvalStatus.LastEvalRunAt is null || EvalStatus.Faithfulness is null)
        {
            return "Run POST /admin/eval to seed benchmark score";
        }

        return $"Benchmark run {EvalStatus.LastEvalRunAt.Value:MMM d, yyyy} · {EvalStatus.QuestionCount ?? 0} golden questions";
    }

    public async Task RefreshIngestStatusAsync(CancellationToken cancellationToken = default)
    {
        if (!IsConnected || ActiveTenant is null)
        {
            return;
        }

        var version = _tenantVersion;
        IngestStatusSnapshot result;
        try
        {
            result = await apiClient.GetIngestStatusAsync(ActiveTenant.Id, cancellationToken);
        }
        catch
        {
            result = UnknownIngestStatus;
        }

        if (version != _tenantVersion || cancellationToken.IsCancellationRequested) return;
        IngestStatus = result;
        Notify();
    }

    public string FormatIngestBadge() => IngestStatus.Status.ToLowerInvariant() switch
    {
        "running" => "Indexing…",
        "failed" => "Ingest failed",
        "completed" when IngestStatus.PdfCount.HasValue && IngestStatus.ChunkCount.HasValue =>
            $"Indexed · {IngestStatus.PdfCount} PDFs · {IngestStatus.ChunkCount} chunks",
        "completed" => "Indexed",
        _ => "Not indexed"
    };

    public void RestoreHistory()
    {
        if (IsProcessing || ActiveTenant is null || Messages.Count != 1 ||
            !_history.TryGetValue(ActiveTenant.Id, out var history)) return;

        Messages = Messages.Concat(history.SelectMany(pair => new[] { pair.Question, pair.Answer })).ToList();
        StatusMessage = "Restored this tenant’s answers from this tab.";
        Notify();
    }

    public void ClearChat()
    {
        if (IsProcessing || ActiveTenant is null) return;
        _history.Remove(ActiveTenant.Id);
        Messages = Messages.Take(1).ToList();
        CanRetry = false;
        ToolLogs = [];
        Telemetry = IdleTelemetry;
        _streamedText = string.Empty;
        _streamedContexts = null;
        _streamToolLogs.Clear();
        StatusMessage = "Chat and saved answers cleared for this tenant.";
        Notify();
    }

    public void StopQuery()
    {
        if (!IsProcessing) return;
        CancelPipeline();
        MarkInterrupted("Answer stopped.");
        IsProcessing = false;
        Notify();
    }

    private void MarkInterrupted(string status)
    {
        StatusMessage = status;
        CanRetry = true;
        if (Messages.LastOrDefault() is { IsStreaming: true } partial)
        {
            Messages = Messages.SkipLast(1).Append(partial with
            {
                Content = partial.Content.Length == 0 ? "No answer received." : partial.Content,
                IsStreaming = false
            }).ToList();
        }
    }

    public Task RetryAsync() => CanRetry && !IsProcessing
        ? RunQueryAsync(Messages.Last(m => m.Role == ChatRole.User).Content, true)
        : Task.CompletedTask;

    public Task SubmitQueryAsync(string query) => RunQueryAsync(query, false);

    private async Task RunQueryAsync(string query, bool retry)
    {
        if (!IsConnected || ActiveTenant is null)
        {
            StatusMessage = ConnectionError ?? "Onboarding API is not connected.";
            Notify();
            return;
        }

        var trimmed = query.Trim();
        if (string.IsNullOrWhiteSpace(trimmed) || IsProcessing)
        {
            return;
        }

        if (!streamClient.IsConfigured)
        {
            StatusMessage = "Onboarding stream client is not configured.";
            Notify();
            return;
        }

        CancelPipeline();
        _pipelineCts = new CancellationTokenSource();
        var token = _pipelineCts.Token;

        CanRetry = false;
        IsProcessing = true;
        StatusMessage = "Retrieving context and invoking MCP tools…";
        ToolLogs = [];
        Telemetry = IdleTelemetry;
        _streamedText = string.Empty;
        _streamedContexts = null;
        _streamToolLogs.Clear();

        Messages = retry
            ? Messages.SkipLast(1).ToList()
            : Messages.Append(new ChatMessage(ChatRole.User, trimmed)).ToList();

        // JS awaits each callback before returning from streamQuery.
        var completed = false;
        string? streamError = null;
        bool AcceptEvent() => !token.IsCancellationRequested && !completed && streamError is null;
        var responseBuilder = new StringBuilder();
        var started = Stopwatch.GetTimestamp();
        var tenantId = ActiveTenant.Id;

        try
        {
            Messages = Messages.Concat([new ChatMessage(ChatRole.Assistant, string.Empty, IsStreaming: true)]).ToList();
            Notify();

            _streamHandlerRef = DotNetObjectReference.Create(new OnboardingStreamHandler(
                toolLog =>
                {
                    if (!AcceptEvent()) return;
                    lock (_streamGate)
                    {
                        _streamToolLogs.Add(toolLog);
                        ToolLogs = _streamToolLogs.ToList();
                    }

                    StatusMessage = $"MCP · {toolLog.ToolName}";
                    Notify();
                },
                chunk =>
                {
                    if (!AcceptEvent()) return;
                    lock (_streamGate)
                    {
                        responseBuilder.Append(chunk);
                        _streamedText = responseBuilder.ToString();
                        Messages = Messages
                            .Take(Messages.Count - 1)
                            .Concat([new ChatMessage(ChatRole.Assistant, _streamedText, IsStreaming: true)])
                            .ToList();
                    }

                    StatusMessage = "Streaming answer…";
                    Notify();
                },
                contexts =>
                {
                    if (!AcceptEvent()) return;
                    lock (_streamGate)
                    {
                        _streamedContexts = contexts;
                    }
                },
                telemetry =>
                {
                    if (!AcceptEvent()) return;
                    Telemetry = telemetry;
                    Notify();
                },
                () => completed = true,
                error => streamError = error));

            await streamClient.StreamQueryAsync(
                OnboardingApiClient.ToBackendTenantId(ActiveTenant.Id),
                trimmed,
                _streamHandlerRef,
                token);

            token.ThrowIfCancellationRequested();
            if (streamError is not null) throw new InvalidOperationException(streamError);
            if (!completed) throw new InvalidOperationException("Stream ended early. Please retry.");

            var answer = new ChatMessage(ChatRole.Assistant, responseBuilder.ToString(),
                Contexts: _streamedContexts, ResponseTime: Stopwatch.GetElapsedTime(started));
            Messages = Messages.SkipLast(1).Append(answer).ToList();

            if (!_history.TryGetValue(tenantId, out var history))
            {
                history = new();
                _history.Add(tenantId, history);
            }
            history.Enqueue((Messages[^2], answer));
            if (history.Count > HistoryLimit) history.Dequeue();

            StatusMessage =
                $"Completed · {Telemetry.RetrievedChunks} chunk(s) retrieved · {FormatLeakSummary(Telemetry)}";
        }
        catch (OperationCanceledException)
        {
            if (!token.IsCancellationRequested) MarkInterrupted("Pipeline cancelled.");
        }
        catch (Exception ex)
        {
            if (!token.IsCancellationRequested) MarkInterrupted($"Pipeline error: {ex.Message}");
        }
        finally
        {
            // A tenant switch may already have started a different query.
            if (!token.IsCancellationRequested)
            {
                _streamHandlerRef?.Dispose();
                _streamHandlerRef = null;
                IsProcessing = false;
                Notify();
            }
        }
    }

    public void ToggleContextExpanded(int messageIndex)
    {
        if (messageIndex < 0 || messageIndex >= Messages.Count)
        {
            return;
        }

        var message = Messages[messageIndex];
        if (message.Contexts is not { Count: > 0 })
        {
            return;
        }

        var updated = message with { ContextExpanded = !message.ContextExpanded };
        Messages = Messages
            .Select((m, i) => i == messageIndex ? updated : m)
            .ToList();

        Notify();
    }

    public void ToggleAdditionalContextsExpanded(int messageIndex)
    {
        if (messageIndex < 0 || messageIndex >= Messages.Count)
        {
            return;
        }

        var message = Messages[messageIndex];
        if (message.Contexts is not { Count: > 1 })
        {
            return;
        }

        var updated = message with { AdditionalContextsExpanded = !message.AdditionalContextsExpanded };
        Messages = Messages
            .Select((m, i) => i == messageIndex ? updated : m)
            .ToList();

        Notify();
    }

    public void Dispose() => CancelPipeline();

    private void CancelPipeline()
    {
        _streamHandlerRef?.Dispose();
        _streamHandlerRef = null;

        if (_pipelineCts is null)
        {
            return;
        }

        _pipelineCts.Cancel();
        _pipelineCts.Dispose();
        _pipelineCts = null;
    }

    private void Notify() => OnChange?.Invoke();

    private static string FormatLeakSummary(TelemetrySnapshot telemetry) =>
        telemetry.IsIdle || telemetry.DataPlaneChecks <= 0
            ? "isolation not measured"
            : $"{telemetry.CrossTenantLeakPercent:F0}% cross-partition reads ({telemetry.DataPlaneChecks} checks)";
}
