import { useCallback, useEffect, useRef, useState } from "react";

const PAUSE = 600; // ms after the last change

// Saves changes by itself, one request at a time, and never an older one last.
// send(changes): saves a Map of what changed since the last time. It has to be the
// same function every time. When it fails, the changes wait for the next try.
function useAutosave(send) {
  const [state, setState] = useState(""); // "", "saving", "saved" or "failed"
  const [problem, setProblem] = useState(null);
  const waiting = useRef(new Map());
  const running = useRef(null);
  const timer = useRef(null);

  // Saves now. Gives true once everything is saved.
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (running.current) return running.current;
    if (!waiting.current.size) return Promise.resolve(true);

    const run = async () => {
      let error = null;
      setState("saving");
      while (waiting.current.size && !error) {
        const changes = waiting.current;
        waiting.current = new Map();
        try {
          await send(changes);
        } catch (requestError) {
          error = requestError;
          // What was typed in the meantime is newer
          waiting.current = new Map([...changes, ...waiting.current]);
        }
      }
      running.current = null;
      setProblem(error);
      setState(error ? "failed" : "saved");
      return !error;
    };
    running.current = run();
    return running.current;
  }, [send]);

  const save = useCallback(
    (key, value) => {
      waiting.current.set(key, value);
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, PAUSE);
    },
    [flush],
  );

  // For something that turned out to be wrong before it was sent
  const drop = useCallback((key) => waiting.current.delete(key), []);
  const clear = useCallback(
    () => setState((current) => (current === "saved" ? "" : current)),
    [],
  );

  // On another page there is no time to wait
  useEffect(() => () => void flush(), [flush]);

  // Still true while it tries again, so nobody can leave just then
  const isUnsaved = problem !== null;

  return { state, problem, isUnsaved, save, drop, flush, clear };
}

export default useAutosave;
