// The requests that need a signed-in user go through apiFetch. When the server answers one of them
// with 401, the session has ended (it expires, or the server was restarted), and retrying can never
// work. apiFetch then tells whoever listens, so the app can send the user to the sign-in page.
//
// Sign in, sign up and the check at startup do not use it: for them a 401 is a normal answer.
type Listener = () => void;

const listeners = new Set<Listener>();

// Calls the listener whenever a request is answered with 401. Returns the function that stops it.
export function onSessionEnded(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  // Called with exactly the arguments the caller gave, so an answer is the same as from fetch itself.
  const res = init === undefined ? await fetch(input) : await fetch(input, init);
  if (res.status === 401) [...listeners].forEach((listener) => listener());
  return res;
}
