/**
 * QQ/OneBot is not part of the DSH bundle. Kept as a small failure surface so
 * the ported runtime can still guard its QQ-only branches with clear errors.
 */
export class OneBotClient {
  constructor() {}

  async sendText() {
    throw new Error('DSH 版直播插件没有 QQ/OneBot 通道；请把回复目标改为「B站弹幕」。');
  }

  async sendSticker() {
    throw new Error('DSH 版直播插件没有 QQ/OneBot 通道；请把回复目标改为「B站弹幕」。');
  }

  async sendImage() {
    throw new Error('DSH 版直播插件没有 QQ/OneBot 通道；不能发送 QQ 图片。');
  }

  close() {}
}
