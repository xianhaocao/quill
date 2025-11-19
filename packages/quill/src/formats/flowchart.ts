import { EmbedBlot, Scope } from 'parchment';
import type { Blot } from 'parchment';
import Delta from 'quill-delta';

// 流程图数据结构
interface FlowchartData {
  nodes: Array<{
    id: string;
    label: string;
    x: number;
    y: number;
  }>;
  edges: Array<{
    from: string;
    to: string;
  }>;
}

class Flowchart extends (EmbedBlot as any) {
  static blotName = 'flowchart';
  static tagName = 'div';
  static className = 'ql-flowchart';
  static scope = Scope.BLOCK;

  private container: HTMLElement;
  private svg: SVGElement;
  private isDragging: boolean = false;
  private draggedNode: HTMLElement | null = null;
  private offsetX: number = 0;
  private offsetY: number = 0;

  constructor(scroll: any, node: Node) {
    super(scroll, node);
    this.container = this.domNode;
    this.container.setAttribute('contenteditable', 'false');
    this.container.classList.add('ql-flowchart-container');
    this.svg = this.createSVG();
    this.container.appendChild(this.svg);
    this.setupEventListeners();
  }

  private createSVG(): SVGElement {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '300px');
    svg.setAttribute('viewBox', '0 0 800 300');
    svg.classList.add('ql-flowchart-svg');
    return svg;
  }

  private setupEventListeners() {
    // 节点拖动事件
    this.container.addEventListener('mousedown', (e) => {
      const target = e.target as HTMLElement;
      if (target.classList.contains('ql-flowchart-node')) {
        this.isDragging = true;
        this.draggedNode = target;
        const rect = target.getBoundingClientRect();
        this.offsetX = e.clientX - rect.left;
        this.offsetY = e.clientY - rect.top;
        e.preventDefault();
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (this.isDragging && this.draggedNode) {
        const containerRect = this.container.getBoundingClientRect();
        const x = e.clientX - containerRect.left - this.offsetX;
        const y = e.clientY - containerRect.top - this.offsetY;
        this.draggedNode.style.transform = `translate(${x}px, ${y}px)`;
        // 更新节点数据
        const nodeId = this.draggedNode.dataset.nodeId;
        if (nodeId) {
          const data = this.value();
          const node = data.nodes.find(n => n.id === nodeId);
          if (node) {
            node.x = x;
            node.y = y;
            this.updateAttributes();
          }
        }
      }
    });

    document.addEventListener('mouseup', () => {
      this.isDragging = false;
      this.draggedNode = null;
    });
  }

  value(): FlowchartData {
    const dataAttr = this.domNode.getAttribute('data-flowchart');
    return dataAttr ? JSON.parse(dataAttr) : {
      nodes: [
        { id: '1', label: 'Start', x: 50, y: 100 },
        { id: '2', label: 'Process', x: 200, y: 100 },
        { id: '3', label: 'End', x: 350, y: 100 },
      ],
      edges: [
        { from: '1', to: '2' },
        { from: '2', to: '3' },
      ],
    };
  }

  format(name: string, value: any) {
    // 支持的格式
  }

  formats(): any {
    return { flowchart: true };
  }

  private render() {
    this.svg.innerHTML = '';
    const data = this.value();

    // 渲染节点
    data.nodes.forEach(node => {
      const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      group.setAttribute('class', 'ql-flowchart-node-group');

      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', (node.x - 50).toString());
      rect.setAttribute('y', (node.y - 25).toString());
      rect.setAttribute('width', '100');
      rect.setAttribute('height', '50');
      rect.setAttribute('rx', '5');
      rect.setAttribute('ry', '5');
      rect.setAttribute('fill', '#4CAF50');
      rect.setAttribute('stroke', '#2E7D32');
      rect.setAttribute('stroke-width', '2');
      group.appendChild(rect);

      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', node.x.toString());
      text.setAttribute('y', node.y.toString());
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('dominant-baseline', 'middle');
      text.setAttribute('fill', 'white');
      text.setAttribute('font-size', '14');
      text.setAttribute('font-family', 'Arial, sans-serif');
      text.textContent = node.label;
      group.appendChild(text);

      const htmlNode = document.createElement('div');
      htmlNode.className = 'ql-flowchart-node';
      htmlNode.dataset.nodeId = node.id;
      htmlNode.style.position = 'absolute';
      htmlNode.style.left = `${node.x - 50}px`;
      htmlNode.style.top = `${node.y - 25}px`;
      htmlNode.style.width = '100px';
      htmlNode.style.height = '50px';
      htmlNode.style.cursor = 'move';
      this.container.appendChild(htmlNode);

      this.svg.appendChild(group);
    });

    // 渲染连线
    data.edges.forEach(edge => {
      const fromNode = data.nodes.find(n => n.id === edge.from);
      const toNode = data.nodes.find(n => n.id === edge.to);
      if (fromNode && toNode) {
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', (fromNode.x + 50).toString());
        line.setAttribute('y1', fromNode.y.toString());
        line.setAttribute('x2', (toNode.x - 50).toString());
        line.setAttribute('y2', toNode.y.toString());
        line.setAttribute('stroke', '#2196F3');
        line.setAttribute('stroke-width', '2');
        line.setAttribute('marker-end', 'url(#arrowhead)');
        this.svg.appendChild(line);
      }
    });

    // 添加箭头标记
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
    marker.setAttribute('id', 'arrowhead');
    marker.setAttribute('markerWidth', '10');
    marker.setAttribute('markerHeight', '10');
    marker.setAttribute('refX', '9');
    marker.setAttribute('refY', '3');
    marker.setAttribute('orient', 'auto');
    const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    polygon.setAttribute('points', '0 0, 10 3, 0 6');
    polygon.setAttribute('fill', '#2196F3');
    marker.appendChild(polygon);
    defs.appendChild(marker);
    this.svg.appendChild(defs);
  }

  private updateAttributes() {
    const data = this.value();
    this.domNode.setAttribute('data-flowchart', JSON.stringify(data));
  }

  static create(value: any) {
    const node = super.create();
    if (typeof value === 'object') {
      // @ts-ignore
      node.setAttribute('data-flowchart', JSON.stringify(value));
    }
    // @ts-ignore
    const flowchart = new Flowchart(null, node);
    flowchart.render();
    return node;
  }

  update(mutations: MutationRecord[], context: any) {
    super.update(mutations, context);
    mutations.forEach(mutation => {
      if (mutation.type === 'attributes' && mutation.attributeName === 'data-flowchart') {
        this.render();
      }
    });
  }
}

export default Flowchart;