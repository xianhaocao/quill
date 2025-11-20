import { InlineBlot, Scope } from 'parchment';
import type { Blot } from 'parchment';

interface CommentData {
  id: string;
  author: string;
  content: string;
  createdAt: number;
  replies?: CommentData[];
}

class Comment extends InlineBlot {
  static blotName = 'comment';
  static tagName = 'span';
  static className = 'ql-comment';
  static scope = Scope.INLINE;
  static whitelist = ['id', 'author', 'content', 'createdAt', 'replies'];

  private data: CommentData;

  constructor(scroll: Blot, node: Node) {
    super(scroll, node);
    this.data = this.parseData();
    this.domNode.setAttribute('contenteditable', 'false');
    this.domNode.classList.add('ql-comment');
    this.updateDisplay();
  }

  private parseData(): CommentData {
    const id = this.domNode.dataset.id || `comment-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    return {
      id,
      author: this.domNode.dataset.author || 'Anonymous',
      content: this.domNode.dataset.content || '',
      createdAt: parseInt(this.domNode.dataset.createdAt || Date.now().toString(), 10),
      replies: this.domNode.dataset.replies ? JSON.parse(this.domNode.dataset.replies) : [],
    };
  }

  private updateDisplay() {
    this.domNode.setAttribute('data-id', this.data.id);
    this.domNode.setAttribute('data-author', this.data.author);
    this.domNode.setAttribute('data-content', this.data.content);
    this.domNode.setAttribute('data-createdAt', this.data.createdAt.toString());
    if (this.data.replies?.length) {
      this.domNode.setAttribute('data-replies', JSON.stringify(this.data.replies));
    }
    this.domNode.title = `${this.data.author}: ${this.data.content}`;
  }

  value(): CommentData {
    return this.data;
  }

  format(name: string, value: any) {
    if (name === 'comment') {
      this.data = { ...this.data, ...value };
      this.updateDisplay();
    }
  }

  formats() {
    return { comment: this.data };
  }

  static create(data: CommentData) {
    const node = super.create();
    // @ts-ignore
    const comment = new Comment(null, node);
    comment.format('comment', data);
    return node;
  }
}

export default Comment;