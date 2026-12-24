using blazor_portfolio_2026.Models.Onboarding;
using Xunit;

public sealed class ChatSearchTests
{
    private static readonly ChatMessage[] Transcript =
    [
        new(ChatRole.System, "limit"),
        new(ChatRole.User, "Limit?"),
        new(ChatRole.Assistant, "LIMIT and limit <b>"),
        new(ChatRole.Assistant, "limit", IsStreaming: true)
    ];

    [Fact]
    public void SearchWrapsAcrossCompletedMessagesAndRepeatedWords()
    {
        var search = new ChatSearch();
        search.Find(Transcript, "limit");
        Assert.Equal(3, search.Count);
        Assert.Equal((1, 0), search.Current);
        search.Move(-1);
        Assert.Equal((2, 10), search.Current);
        search.Move(1);
        Assert.Equal((1, 0), search.Current);
        search.Move(1);
        Assert.Equal((2, 0), search.Current);
    }

    [Fact]
    public void LiteralSearchResetsWhenTranscriptOrTermChanges()
    {
        var search = new ChatSearch();
        search.Find(Transcript, "<b>");
        Assert.Equal((2, 16), search.Current);
        search.Find([], "<b>");
        search.Move(1);
        Assert.Null(search.Current);
        search.Find(Transcript, "   ");
        Assert.Equal(0, search.Count);
        search.Find(Transcript, ".*");
        Assert.Null(search.Current);
    }
}
