import Module from '../core/module.js';
import Quill from '../core/quill.js';
import type { Range } from '../core/selection.js';
import Comment from '../formats/comment.js';

interface CommentPanelProps {
  container?: string | HTMLElement;
}

interface CommentItem {
  id: string;
  range: Range;
  data: {[key: string]: any};
}

class Comments extends Module<CommentPanelProps> {
  static DEFAULTS = {
    container: null,
  };

  private comments: Map<string, CommentItem> = new Map();
  private panel: HTMLElement;
  private activeComment: string | null = null;

  constructor(quill: Quill, options: Partial<CommentPanelProps>) {
    super(quill, options);

    // 创建评论面板
    this.panel = this.createPanel();
    document.body.appendChild(this.panel);

    // 监听选择变化
    this.quill.on(Quill.events.SELECTION_CHANGE, (range) => {
      this.handleSelectionChange(Array.isArray(range) ? range[0] : range);
    });

    // 监听文本变化
    this.quill.on(Quill.events.TEXT_CHANGE, (delta) => {
      this.handleTextChange(delta);
    });

    // 初始化已有的评论
    this.initializeComments();
  }

  private createPanel(): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'ql-comments-panel';
    panel.style.cssText = `
      position: fixed;
      right: 20px;
      top: 100px;
      width: 300px;
      height: 400px;
      background: white;
      border: 1px solid #ccc;
      border-radius: 4px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.1);
      padding: 16px;
      overflow-y: auto;
      z-index: 1000;
      display: none;
    `;

    const header = document.createElement('div');
    header.className = 'ql-comments-header';
    header.style.cssText = 'font-weight: bold; font-size: 18px; margin-bottom: 16px;';
    header.textContent = 'Comments';
    panel.appendChild(header);

    const content = document.createElement('div');
    content.className = 'ql-comments-content';
    panel.appendChild(content);

    const form = document.createElement('div');
    form.className = 'ql-comments-form';
    form.style.cssText = 'margin-top: 16px; padding-top: 16px; border-top: 1px solid #eee;';

    const textarea = document.createElement('textarea');
    textarea.placeholder = 'Add a comment...';
    textarea.style.cssText = 'width: 100%; height: 80px; padding: 8px; border: 1px solid #ddd; border-radius: 4px; resize: vertical;';
    form.appendChild(textarea);

    const button = document.createElement('button');
    button.textContent = 'Add Comment';
    button.style.cssText = 'margin-top: 8px; padding: 8px 16px; background: #2196F3; color: white; border: none; border-radius: 4px; cursor: pointer;';
    button.addEventListener('click', () => {
      this.addComment(textarea.value);
      textarea.value = '';
    });
    form.appendChild(button);

    panel.appendChild(form);

    return panel;
  }

  private initializeComments() {
    const contents = this.quill.getContents();
    contents.ops.forEach((op, index) => {
      if (op.attributes?.comment) {
        const comment = op.attributes.comment;
        this.comments.set(comment.id, {
          id: comment.id,
          range: { index, length: op.insert.length || 0 },
          data: comment,
        });
      }
    });
  }

  private handleSelectionChange(range: Range | null) {
    if (range && range.length > 0) {
      // 显示评论面板
      this.panel.style.display = 'block';
      this.activeComment = null;
      this.renderComments(range);
    } else {
      // 隐藏评论面板
      this.panel.style.display = 'none';
      this.activeComment = null;
    }
  }

  private handleTextChange(delta: any) {
    // 更新评论范围
    const newComments = new Map<string, CommentItem>();
    this.comments.forEach((comment, id) => {
      const newRange = this.transformRange(comment.range, delta);
      if (newRange) {
        newComments.set(id, { ...comment, range: newRange });
      }
    });
    this.comments = newComments;
  }

  private transformRange(range: Range, delta): Range | null {
    let { index, length } = range;
    delta.ops.forEach(op => {
      if (op.insert) {
        const insertLength = typeof op.insert === 'string' ? op.insert.length : 1;
        if (index > op.retain) {
          index += insertLength;
        } else if (index <= op.retain && op.retain < index + length) {
          // 文本被插入到评论范围内，增加评论长度
          length += insertLength;
        }
      } else if (op.delete) {
        if (index < op.retain) {
          // 不影响
        } else if (index <= op.retain && op.retain < index + length) {
          // 评论范围内的文本被删除
          length -= Math.min(op.delete, index + length - op.retain);
        } else if (op.retain <= index) {
          index -= Math.min(op.delete, index - op.retain);
        }
      } else if (op.retain) {
        // do nothing
      }
    });
    if (length <= 0) return null;
    return { index, length };
  }

  private renderComments(range: Range) {
    const content = this.panel.querySelector('.ql-comments-content');
    if (!content) return;

    content.innerHTML = '';

    // 查找当前范围内的评论
    const rangeComments = Array.from(this.comments.values()).filter(comment => {
      return comment.range.index < range.index + range.length && 
             comment.range.index + comment.range.length > range.index;
    });

    if (rangeComments.length === 0) {
      const noComments = document.createElement('div');
      noComments.textContent = 'No comments yet';
      noComments.style.cssText = 'color: #999; padding: 8px 0;';
      content.appendChild(noComments);
      return;
    }

    rangeComments.forEach(comment => {
      const commentDiv = this.createCommentElement(comment.data);
      content.appendChild(commentDiv);
    });
  }

  private createCommentElement(data) {
    const commentDiv = document.createElement('div');
    commentDiv.className = 'ql-comment-item';
    commentDiv.style.cssText = 'margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #eee;';

    const author = document.createElement('div');
    author.className = 'ql-comment-author';
    author.style.cssText = 'font-weight: bold; margin-bottom: 4px;';
    author.textContent = data.author;
    commentDiv.appendChild(author);

    const time = document.createElement('div');
    time.className = 'ql-comment-time';
    time.style.cssText = 'font-size: 12px; color: #666; margin-bottom: 8px;';
    time.textContent = new Date(data.createdAt).toLocaleString();
    commentDiv.appendChild(time);

    const content = document.createElement('div');
    content.className = 'ql-comment-content';
    content.textContent = data.content;
    commentDiv.appendChild(content);

    if (data.replies?.length) {
      const replies = document.createElement('div');
      replies.className = 'ql-comment-replies';
      replies.style.cssText = 'margin-left: 16px; margin-top: 8px;';
      data.replies.forEach(reply => {
        const replyDiv = this.createCommentElement(reply);
        replies.appendChild(replyDiv);
      });
      commentDiv.appendChild(replies);
    }

    return commentDiv;
  }

  public addComment(content: string) {
    const range = this.quill.selection.getRange();
    if (!range || range.length === 0) return;

    const commentData = {
      author: 'Current User',
      content,
      createdAt: Date.now(),
      replies: [],
    };

    // 在选中的文本上添加评论格式
    this.quill.formatText(range.index, range.length, 'comment', commentData);

    // 存储评论
    this.comments.set(commentData.id, {
      id: commentData.id,
      range,
      data: commentData,
    });

    // 重新渲染评论面板
    const activeRange = Array.isArray(range) ? range[0] : range;
    this.renderComments(activeRange);
  }

  public deleteComment(id: string) {
    const comment = this.comments.get(id);
    if (!comment) return;

    // 移除评论格式
    this.quill.removeFormat(comment.range.index, comment.range.length);

    // 从地图中移除
    this.comments.delete(id);

    // 重新渲染评论面板
    const range = this.quill.selection.getRange();
    if (range) {
      const activeRange = Array.isArray(range) ? range[0] : range;
      this.renderComments(activeRange);
    }
  }

  public replyToComment(id: string, content: string) {
    const comment = this.comments.get(id);
    if (!comment) return;

    const replyData = {
      author: 'Current User',
      content,
      createdAt: Date.now(),
      replies: [],
    };

    // 更新评论数据
    comment.data.replies = [...(comment.data.replies || []), replyData];

    // 更新文本格式
    this.quill.formatText(comment.range.index, comment.range.length, 'comment', comment.data);

    // 重新渲染评论面板
    const range = this.quill.selection.getRange();
    if (range) {
      const activeRange = Array.isArray(range) ? range[0] : range;
      this.renderComments(activeRange);
    }
  }
}

export default Comments;