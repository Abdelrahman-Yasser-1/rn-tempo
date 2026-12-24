import type { ReactNode } from 'react';

import { parseMarkdown, type InlineNode } from './markdown.ts';
import styles from './markdown.module.css';

// The parser gives the same nodes for the same text, so the position is a good key.
function inline(nodes: readonly InlineNode[]): ReactNode[] {
  return nodes.map((node, index) => {
    switch (node.type) {
      case 'text':
        return node.text;
      case 'code':
        return <code key={index}>{node.text}</code>;
      case 'strong':
        return <strong key={index}>{inline(node.children)}</strong>;
      case 'em':
        return <em key={index}>{inline(node.children)}</em>;
      case 'link':
        return (
          <a key={index} href={node.href} target="_blank" rel="noreferrer">
            {inline(node.children)}
          </a>
        );
      case 'break':
        return <br key={index} />;
    }
  });
}

/** `#` in a text is below the title of the preview, which is an `h3`. */
const HEADINGS = { 1: 'h4', 2: 'h5', 3: 'h6' } as const;

/** Shows Markdown the way the app does. HTML in the text stays text. */
export function Markdown({ children }: { children: string }) {
  return (
    <div className={styles['markdown']}>
      {parseMarkdown(children).map((block, index) => {
        switch (block.type) {
          case 'heading': {
            const Heading = HEADINGS[block.level];
            return <Heading key={index}>{inline(block.children)}</Heading>;
          }
          case 'paragraph':
            return <p key={index}>{inline(block.children)}</p>;
          case 'list': {
            const items = block.items.map((item, at) => <li key={at}>{inline(item)}</li>);
            return block.isOrdered ? (
              <ol key={index} start={block.start}>
                {items}
              </ol>
            ) : (
              <ul key={index}>{items}</ul>
            );
          }
        }
      })}
    </div>
  );
}
