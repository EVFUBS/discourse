// Passes raw microphone samples to the page. Audio worklets must be standalone scripts, so this one isn't bundled.
registerProcessor(
  'capture',
  class extends AudioWorkletProcessor {
    process([input]) {
      const channel = input[0]
      if (channel) this.port.postMessage(channel.slice())
      return true
    }
  }
)
