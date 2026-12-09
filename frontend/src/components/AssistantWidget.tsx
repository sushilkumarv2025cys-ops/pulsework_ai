import { useState, type FormEvent } from 'react';
import axios from 'axios';
import { Bot, Info, Loader2, MessageCircle, Send, UserRound, X } from 'lucide-react';
import { sendAssistantMessage, type AssistantMessage } from '@/lib/api';

const MAX_MESSAGE_LENGTH = 200;

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    return error.response?.data?.error ?? 'The assistant could not respond. Please try again.';
  }
  return 'The assistant could not respond. Please try again.';
}

export function AssistantWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setError(`Please use ${MAX_MESSAGE_LENGTH} characters or fewer.`);
      return;
    }

    const previousMessages = messages;
    const nextMessages = [...messages, { role: 'user' as const, content: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const reply = await sendAssistantMessage(nextMessages.slice(-12));
      setMessages([...nextMessages, { role: 'model', content: reply }]);
    } catch (requestError) {
      setMessages(previousMessages);
      setInput(trimmed);
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitMessage(input);
  }

  return (
    <>
      {open && (
        <section
          aria-label="AI assistant chat"
          className="fixed bottom-24 right-4 z-[60] flex h-[min(34rem,calc(100vh-8rem))] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-2xl shadow-neutral-900/20 sm:right-6"
        >
          <header className="flex items-center justify-between border-b border-amber-100 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                <Bot className="h-5 w-5" />
              </span>
              <span className="text-sm font-bold text-neutral-900">AI Assistant</span>
              <span
                title="Task details and messages are sent to Google Gemini. The assistant is read-only."
                aria-label="Task details and messages are sent to Google Gemini. The assistant is read-only."
              >
                <Info className="h-4 w-4 text-neutral-400" />
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
              aria-label="Close AI assistant"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <section aria-label="Conversation" aria-live="polite" className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.map((message, index) => {
              const isAssistant = message.role === 'model';
              return (
                <div key={`${index}-${message.role}`} className={`flex gap-2.5 ${isAssistant ? '' : 'flex-row-reverse'}`}>
                  <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    isAssistant ? 'bg-orange-100 text-orange-600' : 'bg-neutral-100 text-neutral-600'
                  }`}>
                    {isAssistant ? <Bot className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
                  </div>
                  <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    isAssistant ? 'bg-neutral-50 text-neutral-800' : 'bg-orange-500 text-white'
                  }`}>
                    {message.content}
                  </div>
                </div>
              );
            })}
            {loading && (
              <div className="flex items-center gap-2 text-sm text-neutral-500">
                <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
                Gemini is thinking…
              </div>
            )}
            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}
          </section>

          <form onSubmit={handleSubmit} className="flex gap-2 border-t border-amber-100 p-3">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              aria-label="Message the workspace assistant"
              className="min-w-0 flex-1 rounded-xl border border-amber-100 px-3 py-2.5 text-sm text-neutral-800 outline-none focus:border-orange-400"
            />
            <span aria-hidden="true" className="shrink-0 text-xs text-neutral-400">
              {input.length}/{MAX_MESSAGE_LENGTH}
            </span>
            <button
              type="submit"
              disabled={!input.trim() || loading}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white disabled:cursor-not-allowed disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="fixed bottom-5 right-5 z-[60] flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl shadow-orange-600/30 transition-transform hover:scale-105"
        style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
        aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}
        aria-expanded={open}
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </>
  );
}
