namespace blazor_portfolio_2026.Models.Onboarding;

public sealed class ChatSearch
{
    private readonly List<(int Message, int Offset)> _matches = [];

    public int Count => _matches.Count;
    public int Index { get; private set; }
    public (int Message, int Offset)? Current => Count == 0 ? null : _matches[Index];

    public void Find(IReadOnlyList<ChatMessage> messages, string term)
    {
        _matches.Clear();
        Index = 0;
        if (string.IsNullOrWhiteSpace(term)) return;

        for (var i = 0; i < messages.Count; i++)
        {
            var message = messages[i];
            if (message.Role == ChatRole.System || message.IsStreaming) continue;
            var offset = 0;
            while ((offset = message.Content.IndexOf(term, offset, StringComparison.OrdinalIgnoreCase)) >= 0)
            {
                _matches.Add((i, offset));
                offset += term.Length;
            }
        }
    }

    public void Move(int direction)
    {
        if (Count > 0) Index = (Index + direction + Count) % Count;
    }
}
