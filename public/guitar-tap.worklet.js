/* 기타 입력을 1024샘플씩 묶어서, 첫 샘플의 오디오 시각과 함께 보내요 */
class GuitarTap extends AudioWorkletProcessor {
  constructor(options) {
    super()
    this.channel = (options.processorOptions && options.processorOptions.channel) || 0
    this.buf = new Float32Array(1024)
    this.n = 0
    this.t0 = 0
    this.port.onmessage = (e) => {
      if (e.data && typeof e.data.channel === 'number') this.channel = e.data.channel
    }
  }
  process(inputs) {
    const input = inputs[0]
    if (!input || !input.length) return true
    const ch = input[Math.min(this.channel, input.length - 1)]
    if (!ch) return true
    for (let i = 0; i < ch.length; i++) {
      if (this.n === 0) this.t0 = currentTime + i / sampleRate
      this.buf[this.n++] = ch[i]
      if (this.n === 1024) {
        this.port.postMessage({ t: this.t0, sr: sampleRate, data: this.buf }, [this.buf.buffer])
        this.buf = new Float32Array(1024)
        this.n = 0
      }
    }
    return true
  }
}
registerProcessor('guitar-tap', GuitarTap)
