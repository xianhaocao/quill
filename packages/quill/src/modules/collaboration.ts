import Module from '../core/module.js';
import Quill from '../core/quill.js';
import Delta, { Op } from 'quill-delta';

interface CollaborationOptions {
  user?: string;
  onSendDelta?: (delta: Delta, user: string) => void;
  onReceiveDelta?: (delta: Delta, user: string) => void;
}

interface Version {
  delta: Delta;
  version: number;
  user: string;
}

class Collaboration extends Module<CollaborationOptions> {
  static DEFAULTS = {
    user: 'anonymous',
    onSendDelta: () => {},
    onReceiveDelta: () => {},
  };

  private version: number = 0;
  private history: Version[] = [];
  private pendingDeltas: Delta[] = [];
  private isApplyingRemote: boolean = false;

  constructor(quill: Quill, options: Partial<CollaborationOptions>) {
    super(quill, options);

    // 监听本地文本变化
    this.quill.on(Quill.events.TEXT_CHANGE, (delta, oldDelta, source) => {
      if (source === Quill.sources.USER && !this.isApplyingRemote) {
        this.handleLocalChange(delta);
      }
    });

    // 模拟远程Delta接收
    this.quill.on('remote-delta', (delta, user) => {
      this.handleRemoteDelta(delta, user);
    });
  }

  private handleLocalChange(delta: Delta) {
    // 应用版本号
    const versionedDelta = new Delta(delta.ops);
    this.history.push({
      delta: versionedDelta,
      version: this.version++,
      user: this.options.user || 'anonymous',
    });

    // 发送到服务器
    this.options.onSendDelta?.(versionedDelta, this.options.user || 'anonymous');
  }

  private handleRemoteDelta(delta: Delta, user: string) {
    this.isApplyingRemote = true;

    try {
      // 合并远程Delta到本地
      const mergedDelta = this.mergeDeltas(this.quill.getContents(), delta);
      this.quill.updateContents(mergedDelta, Quill.sources.API);

      // 记录远程版本
      this.history.push({
        delta,
        version: this.version++,
        user,
      });

      // 处理待处理的Deltas
      while (this.pendingDeltas.length > 0) {
        const pendingDelta = this.pendingDeltas.shift();
        if (pendingDelta) {
          const pendingMerged = this.mergeDeltas(this.quill.getContents(), pendingDelta);
          this.quill.updateContents(pendingMerged, Quill.sources.API);
        }
      }

      this.options.onReceiveDelta?.(delta, user);
    } catch (error) {
      console.error('Error applying remote delta:', error);
      this.pendingDeltas.push(delta);
    } finally {
      this.isApplyingRemote = false;
    }
  }

  private mergeDeltas(local: Delta, remote: Delta): Delta {
    // 使用OT算法合并两个Deltas
    // 这是一个简化的实现，实际应用中需要更复杂的OT/CRDT算法

    const merged = new Delta();
    let localIndex = 0;
    let remoteIndex = 0;
    let localOps = Array.isArray(local.ops) ? [...local.ops] : [];
    let remoteOps = Array.isArray(remote.ops) ? [...remote.ops] : [];

    while (localOps.length > 0 || remoteOps.length > 0) {
      if (localOps.length === 0) {
        merged.ops.push(...remoteOps);
        break;
      } else if (remoteOps.length === 0) {
        merged.ops.push(...localOps);
        break;
      }

      const localOp = localOps[0];
      const remoteOp = remoteOps[0];

      if (localOp.delete != null && remoteOp.delete != null) {
        // 都删除，取最大的删除长度
        const deleteLength = Math.max(Number(localOp.delete), Number(remoteOp.delete));
        merged.delete(deleteLength);
        localOps.shift();
        remoteOps.shift();
      } else if (localOp.insert != null && remoteOp.insert != null) {
        // 都插入，远程插入在本地之前
        merged.insert(remoteOp.insert);
        merged.insert(localOp.insert);
        localOps.shift();
        remoteOps.shift();
      } else if (localOp.retain != null && remoteOp.retain != null) {
        // 都保留，取最小的保留长度
        const retainLength = Math.min(Number(localOp.retain), Number(remoteOp.retain));
        merged.retain(retainLength);
        const remainingLocalRetain = (localOp.retain as number) - retainLength;
        const remainingRemoteRetain = (remoteOp.retain as number) - retainLength;

        if (remainingLocalRetain > 0) {
          localOp.retain = remainingLocalRetain;
        } else {
          localOps.shift();
        }

        if (remainingRemoteRetain > 0) {
          remoteOp.retain = remainingRemoteRetain;
        } else {
          remoteOps.shift();
        }
      } else if (remoteOp.insert != null) {
        // 远程插入，本地保留或删除
        merged.insert(remoteOp.insert);
        remoteOps.shift();
      } else if (localOp.insert != null) {
        // 本地插入，远程保留
        if (remoteOp.retain != null) {
          const retainLength = Math.min(Number(remoteOp.retain), 1);
          merged.retain(retainLength);
          const remainingRemoteRetain = (remoteOp.retain as number) - retainLength;
          if (remainingRemoteRetain > 0) {
            remoteOp.retain = remainingRemoteRetain;
          } else {
            remoteOps.shift();
          }
        }
        merged.insert(localOp.insert);
        localOps.shift();
      } else if (remoteOp.delete != null) {
        // 远程删除，本地保留
        merged.delete(Number(remoteOp.delete));
        remoteOps.shift();
      } else if (localOp.delete != null) {
        // 本地删除，远程保留
        if (remoteOp.retain != null) {
          const retainLength = Math.min(Number(remoteOp.retain), Number(localOp.delete));
          merged.delete(retainLength);
          const remainingRemoteRetain = (remoteOp.retain as number) - retainLength;
          if (remainingRemoteRetain > 0) {
            remoteOp.retain = remainingRemoteRetain;
          } else {
            remoteOps.shift();
          }
        }
      }
    }

    return merged;
  }

  // 发送当前文档状态
  public sendDocument() {
    const contents = this.quill.getContents();
    this.options.onSendDelta?.(contents, this.options.user || 'anonymous');
  }

  // 接收文档状态
  public receiveDocument(contents: Delta) {
    this.isApplyingRemote = true;
    try {
      this.quill.setContents(contents, Quill.sources.API);
      this.version = 0;
      this.history = [];
      this.pendingDeltas = [];
    } finally {
      this.isApplyingRemote = false;
    }
  }

  public getVersion(): number {
    return this.version;
  }

  public getHistory(): Version[] {
    return [...this.history];
  }
}

export default Collaboration;