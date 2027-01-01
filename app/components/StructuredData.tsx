// 구조화 데이터 (2027-01-01 검색 노출 2차, 내용은 lib/seo SchemaNode) — schema.org 마이크로데이터를 눈에 안 보이는 태그로 그린다.
// itemProp 이 붙은 meta·link 는 React 가 <head> 로 옮기지 않아 이 자리에 그대로 남는다.
import type { SchemaNode } from "@/lib/seo";

const URL_PROPS = new Set(["url", "item", "image"]);

function Node({ node, prop }: { node: SchemaNode; prop?: string }) {
  return (
    <div itemScope itemType={`https://schema.org/${node.type}`} itemProp={prop}>
      {Object.entries(node.props).flatMap(([key, value]) => {
        if (value === null || value === undefined || value === "") return [];
        if (Array.isArray(value)) return value.map((v, i) => <Node key={`${key}-${i}`} node={v} prop={key} />);
        if (typeof value === "object") return [<Node key={key} node={value} prop={key} />];
        return [URL_PROPS.has(key) ? <link key={key} itemProp={key} href={String(value)} /> : <meta key={key} itemProp={key} content={String(value)} />];
      })}
    </div>
  );
}

export default function StructuredData({ nodes }: { nodes: SchemaNode[] }) {
  return (
    <div hidden>
      {nodes.map((n) => (
        <Node key={n.type} node={n} />
      ))}
    </div>
  );
}
