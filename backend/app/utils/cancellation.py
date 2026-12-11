from threading import Lock


class ChatCancelled(Exception):
    """Raised when the user cancels an active chat request."""
    pass


class ChatCancellation:

    def __init__(self):
        self._lock = Lock()
        self._cancelled = False
        self._committing = False

    def cancel(self) -> bool:

        with self._lock:

            if self._committing:
                return False

            self._cancelled = True

            return True

    def is_cancelled(self) -> bool:

        with self._lock:
            return self._cancelled

    def check(self):

        with self._lock:

            if self._cancelled:
                raise ChatCancelled(
                    "Chat generation cancelled."
                )

    def begin_commit(self):

        with self._lock:

            if self._cancelled:
                raise ChatCancelled(
                    "Chat generation cancelled."
                )

            self._committing = True