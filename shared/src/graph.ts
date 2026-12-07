/** The node store produced by tools/import-jsonld.mjs (web/public/graph.json). */

export interface GraphNodeType {
  id: string;
  iri: string;
  label: string;
  /** dg_core base type IRI (Question, Claim, Evidence, Source) or null for extension types. */
  baseType: string | null;
  prefix: string;
  color: string;
  description: string;
}

export interface GraphRelationType {
  id: string;
  iri: string;
  label: string;
  inverseOf: string | null;
  domain: string[];
  range: string[];
  coreType: string | null;
}

/** A grounding screenshot from the source paper (quote crop, table, or figure). */
export interface GroundingImage {
  kind: "quote" | "table" | "figure" | "other";
  /** Short label, e.g. "Table 7, p. 18". */
  label: string;
  caption: string | null;
  url: string;
}

/** A task, from the task/* tags. */
export interface GraphTask {
  /** The tag without its "task/" prefix. */
  id: string;
  label: string;
  /** Number of nodes tagged with it. */
  count: number;
}

export interface GraphNode {
  id: string;
  iri: string;
  url: string | null;
  type: string;
  title: string;
  /** Display text for cards and lists: explicit label, else first alias, else title. */
  label: string;
  aliases: string[];
  /** Task ids from the node's task/* tags. */
  tasks: string[];
  grounding: GroundingImage[];
  content: string;
  created: string | null;
  modified: string | null;
  creator: string | null;
  status: string | null;
  tags: string[];
  extras: Record<string, unknown>;
}

export interface GraphRelation {
  id: string;
  type: string;
  source: string;
  destination: string;
}

export interface GraphSource {
  iri: string;
  title: string | null;
  generatedAt: string | null;
  file: string;
}

export interface GraphData {
  generatedAt: string;
  sources: GraphSource[];
  nodeTypes: GraphNodeType[];
  relationTypes: GraphRelationType[];
  tasks: GraphTask[];
  nodes: GraphNode[];
  relations: GraphRelation[];
}
