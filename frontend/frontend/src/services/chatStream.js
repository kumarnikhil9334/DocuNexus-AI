import socket from './socket'

export function startChatStream({
  payload,
  onToken,
  onStatus
}) {
  if (!socket.connected) {
    throw new Error('Real-time connection unavailable.')
  }

  const requestId = crypto.randomUUID()

  let settled = false

  const matchesRequest = data =>
    data?.request_id === requestId

  const promise = new Promise((resolve, reject) => {

    const cleanup = () => {
      socket.off('chat_status', handleStatus)
      socket.off('chat_token', handleToken)
      socket.off('chat_complete', handleComplete)
      socket.off('chat_cancelled', handleCancelled)
      socket.off('chat_error', handleError)
      socket.off('disconnect', handleDisconnect)
    }

    const finish = (callback, value) => {
      if (settled) return

      settled = true
      cleanup()
      callback(value)
    }

    const handleStatus = data => {
      if (!matchesRequest(data) || settled) return

      onStatus?.(data.message)
    }

    const handleToken = data => {
      if (!matchesRequest(data) || settled) return

      onToken?.(data.content || '')
    }

    const handleComplete = data => {
      if (!matchesRequest(data)) return

      finish(resolve, {
        status: 'completed',
        data
      })
    }

    const handleCancelled = data => {
      if (!matchesRequest(data)) return

      finish(resolve, {
        status: 'cancelled',
        data
      })
    }

    const handleError = data => {
      if (!matchesRequest(data)) return

      finish(
        reject,
        new Error(
          data.message || 'Unable to generate response.'
        )
      )
    }

    const handleDisconnect = () => {
      finish(
        reject,
        new Error(
          'Connection lost. Check chat history before retrying.'
        )
      )
    }

    socket.on('chat_status', handleStatus)
    socket.on('chat_token', handleToken)
    socket.on('chat_complete', handleComplete)
    socket.on('chat_cancelled', handleCancelled)
    socket.on('chat_error', handleError)
    socket.on('disconnect', handleDisconnect)

    try {
      socket.emit('chat_start', {
        ...payload,
        request_id: requestId
      })
    } catch (error) {
      finish(reject, error)
    }
  })

  const stop = () => {
    return new Promise((resolve, reject) => {

      if (settled || !socket.connected) {
        resolve({
          accepted: false,
          message: 'No active generation.'
        })
        return
      }

      const timeout = setTimeout(() => {
        reject(
          new Error('Stop confirmation timed out.')
        )
      }, 8000)

      socket.emit(
        'chat_stop',
        { request_id: requestId },
        response => {
          clearTimeout(timeout)
          resolve(response)
        }
      )
    })
  }

  return {
    requestId,
    promise,
    stop
  }
}