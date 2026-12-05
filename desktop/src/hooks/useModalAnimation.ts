import { useState, useEffect, useCallback, useRef } from "react";

/**
 * Hook reutilizável de animação de entrada e saída (mount/unmount suave) para modais.
 * Elimina o fechamento abrupto (unmount em 0ms) sem exigir bibliotecas externas pesadas.
 */
export function useModalAnimation(
  isOpen: boolean,
  onClose: () => void,
  durationMs = 140
) {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isClosingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (isOpen) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      isClosingRef.current = false;
      setShouldRender(true);
      setIsClosing(false);
    } else if (shouldRender && !isClosingRef.current) {
      isClosingRef.current = true;
      setIsClosing(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        isClosingRef.current = false;
        setShouldRender(false);
        setIsClosing(false);
      }, durationMs);
    }
  }, [isOpen, shouldRender, durationMs]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const requestClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      isClosingRef.current = false;
      setShouldRender(false);
      setIsClosing(false);
      onCloseRef.current();
    }, durationMs);
  }, [durationMs]);

  return {
    shouldRender,
    isClosing,
    requestClose,
    backdropClassName: isClosing ? "animate-backdrop-out" : "animate-backdrop-in",
    modalClassName: isClosing ? "animate-modal-out" : "animate-modal-in",
  };
}
