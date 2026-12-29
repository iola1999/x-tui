type TwitterDaemonStdin = WritableStream<Uint8Array> | Bun.FileSink

export type TwitterDaemonProcess = {
  stdin: TwitterDaemonStdin | null
  stdout: ReadableStream<Uint8Array> | null
  stderr: ReadableStream<Uint8Array> | null
  exited: Promise<number>
  kill: (signal?: NodeJS.Signals) => void
}

type Pending = {
  resolve: (value: any) => void
  reject: (reason: Error) => void
}

export class TwitterDaemonRemoteError extends Error {}
export class TwitterDaemonTransportError extends Error {}

export class TwitterDaemonClient {
  #spawn: () => TwitterDaemonProcess
  #proc: TwitterDaemonProcess | null = null
  #writer: ((chunk: Uint8Array) => Promise<void>) | null = null
  #pending = new Map<string, Pending>()
  #nextId = 1
  #stderrTail = ''

  constructor(spawn: () => TwitterDaemonProcess) {
    this.#spawn = spawn
  }

  async request<T>(op: string, params: Record<string, unknown>): Promise<T> {
    if (!this.#proc) this.#start()
    const proc = this.#proc!
    const id = String(this.#nextId++)
    const line = new TextEncoder().encode(`${JSON.stringify({ id, op, params })}\n`)
    return new Promise<T>((resolve, reject) => {
      this.#pending.set(id, { resolve, reject })
      this.#writer!(line).catch(err => this.#fail(proc, err.message))
    })
  }

  close(): void {
    if (this.#proc) this.#fail(this.#proc, 'twitter daemon closed')
  }

  #start(): void {
    let proc: TwitterDaemonProcess
    try {
      proc = this.#spawn()
    } catch (err) {
      throw new TwitterDaemonTransportError((err as Error).message)
    }
    const { stdin, stdout, stderr } = proc
    if (!stdin || !stdout) {
      proc.kill('SIGTERM')
      throw new TwitterDaemonTransportError('twitter daemon requires piped stdin/stdout')
    }
    this.#proc = proc
    this.#stderrTail = ''
    if ('getWriter' in stdin) {
      const writer = stdin.getWriter()
      this.#writer = chunk => writer.write(chunk)
    } else {
      this.#writer = async chunk => {
        await stdin.write(chunk)
        await stdin.flush?.()
      }
    }
    void this.#readLoop(proc, stdout)
    if (stderr) void this.#readStderr(proc, stderr)
  }

  async #readLoop(proc: TwitterDaemonProcess, stream: ReadableStream<Uint8Array>): Promise<void> {
    const reader = stream.getReader()
    const decoder = new TextDecoder()
    let buffered = ''
    try {
      while (this.#proc === proc) {
        const { value, done } = await reader.read()
        if (this.#proc !== proc) return
        buffered += decoder.decode(value, { stream: !done })
        const lines = buffered.split('\n')
        buffered = done ? '' : lines.pop()!
        for (const line of lines) if (line.trim()) this.#handleLine(line)
        if (done) break
      }
      // Drain stdout before rejecting outstanding requests. The process can
      // exit while its final JSONL response is still buffered in the pipe.
      const detail = this.#stderrTail.trim()
      this.#fail(proc, `twitter daemon exited${detail ? `: ${detail}` : ''}`)
    } catch (err) {
      this.#fail(proc, (err as Error).message)
    }
  }

  async #readStderr(proc: TwitterDaemonProcess, stream: ReadableStream<Uint8Array>): Promise<void> {
    const reader = stream.getReader()
    const decoder = new TextDecoder()
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (this.#proc !== proc) return
        this.#stderrTail = (this.#stderrTail + decoder.decode(value, { stream: !done })).slice(-4000)
        if (done) return
      }
    } catch {
      // Responses and request failures arrive on stdout.
    }
  }

  #handleLine(line: string): void {
    const msg = JSON.parse(line)
    const pending = this.#pending.get(msg?.id)
    if (!pending || typeof msg.ok !== 'boolean' || (msg.ok && !('result' in msg))) {
      throw new TwitterDaemonTransportError('Invalid response from twitter daemon')
    }
    this.#pending.delete(msg.id)
    if (msg.ok) pending.resolve(msg.result)
    else pending.reject(new TwitterDaemonRemoteError(msg.error?.message ?? 'twitter daemon request failed'))
  }

  #fail(proc: TwitterDaemonProcess, message: string): void {
    if (this.#proc !== proc) return
    this.#proc = null
    this.#writer = null
    const err = new TwitterDaemonTransportError(message)
    for (const { reject } of this.#pending.values()) reject(err)
    this.#pending.clear()
    try {
      proc.kill('SIGTERM')
    } catch {
      // The process may have exited before stdout closed.
    }
  }
}
