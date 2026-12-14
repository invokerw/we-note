import { StreamLanguage } from "@codemirror/language";
import { Tag } from "@lezer/highlight";

export const mermaidEdge = Tag.define();

// Keep editing responsive even when a diagram is incomplete. Rendering and
// validation stay in the lazily loaded Mermaid library.
const keywords = new Set(`graph flowchart subgraph end direction TD TB LR RL BT classDef class style linkStyle click
sequenceDiagram participant actor as activate deactivate create destroy Note over right left of loop alt else opt par and rect critical option break autonumber
classDiagram classDiagram-v2 namespace note for callback stateDiagram stateDiagram-v2 state fork join choice erDiagram
mindmap gantt dateFormat axisFormat tickInterval excludes includes todayMarker title section milestone active done crit after
pie showData timeline gitGraph commit branch checkout switch merge cherry-pick id tag type
journey quadrantChart requirementDiagram C4Context C4Container C4Component C4Dynamic C4Deployment sankey-beta
xychart xychart-beta bar line block-beta architecture-beta kanban packet-beta radar-beta treemap-beta accTitle accDescr`.split(/\s+/));

export const mermaidLanguage = StreamLanguage.define({
  name: "mermaid",
  tokenTable: { mermaidEdge },
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match("%%")) {
      stream.skipToEnd();
      return "comment";
    }
    // Match ER cardinalities before pipe-delimited flowchart labels.
    if (stream.match(/^[|o}{]{2}(?:--|\.\.)[|o}{]{2}/) ||
        stream.match(/^(?:[<ox*]?[=-][=.\-]+[>ox)*]{0,2}|[<ox]?-([>)]{1,2}|x)|\.{2}>|[<>|}{o*]+[-.]{2}[<>|}{o*]+)/))
      return "mermaidEdge";
    if (stream.match(/^"(?:[^"\\]|\\.)*"?/) || stream.match(/^\|[^|\n]*\|/)) return "string";
    if (stream.match(/^\d+(?:\.\d+)?\b/)) return "number";
    if (stream.match(/^[\w\u0080-\uffff]+(?:-[a-zA-Z0-9_]+)*/)) {
      return keywords.has(stream.current()) ? "keyword" : "propertyName";
    }
    stream.next();
    return null;
  },
  languageData: { commentTokens: { line: "%%" } },
});
