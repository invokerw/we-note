import { useEffect } from "react";
import { Button, Modal } from "antd";
import {
  ApartmentOutlined, BranchesOutlined, CalendarOutlined, ClockCircleOutlined,
  DeploymentUnitOutlined, NodeIndexOutlined, PartitionOutlined, PieChartOutlined,
  SwapOutlined, TableOutlined,
} from "@ant-design/icons";

const templates = [
  { name: "流程图", icon: ApartmentOutlined, code: `flowchart TD
  A[草稿] --> B{校对通过？}
  B -->|是| C[发布]
  B -->|否| D[修订]
  D --> B` },
  { name: "思维导图", icon: PartitionOutlined, code: `mindmap
  root((读书笔记))
    核心观点
      关键段落
      我的理解
    实践
      下一步行动` },
  { name: "时序图", icon: SwapOutlined, code: `sequenceDiagram
  participant A as 作者
  participant B as 编辑
  A->>B: 提交初稿
  B-->>A: 反馈修改意见
  A->>B: 确认终稿` },
  { name: "甘特图", icon: CalendarOutlined, code: `gantt
  title 项目计划
  dateFormat YYYY-MM-DD
  axisFormat %m/%d
  todayMarker off
  section 交付
  调研 :a, 2026-01-05, 2d
  开发 :b, after a, 4d
  验收 :c, after b, 1d` },
  { name: "饼图", icon: PieChartOutlined, code: `pie showData
  title 时间分配
  "阅读" : 40
  "写作" : 35
  "讨论" : 25` },
  { name: "时间线", icon: ClockCircleOutlined, code: `timeline
  title 共读计划
  第一周 : 确定书目
  第二周 : 整理笔记
  第三周 : 交流观点` },
  { name: "状态图", icon: NodeIndexOutlined, code: `stateDiagram-v2
  [*] --> 待办
  待办 --> 进行中 : 开始
  进行中 --> 已完成 : 提交
  已完成 --> [*]` },
  { name: "实体关系图", icon: TableOutlined, code: `erDiagram
  NOTEBOOK ||--o{ NOTE : contains
  NOTE }o--o{ TAG : has` },
  { name: "类图", icon: DeploymentUnitOutlined, code: `classDiagram
  class Notebook {
    +String name
  }
  class Note {
    +String title
    +save()
  }
  Notebook "1" --> "*" Note` },
  { name: "Git 分支图", icon: BranchesOutlined, code: `gitGraph
  commit id: "初稿"
  branch review
  checkout review
  commit id: "补充案例"
  checkout main
  merge review id: "发布"` },
];

export function MermaidTemplates({ insert, close }: { insert: (code: string) => void; close: () => void }) {
  useEffect(() => {
    const back = (event: Event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing) back(event);
    };
    window.addEventListener("keydown", escape, true);
    window.addEventListener("wenote-choice-back", back, true);
    return () => {
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("wenote-choice-back", back, true);
    };
  }, [close]);
  return <Modal open centered title="选择 Mermaid 模板" width={520} footer={null} onCancel={close}>
    <div className="mermaid-templates">
      {templates.map(({ name, icon: Icon, code }) => (
        <Button key={name} aria-label={name} onClick={() => { close(); insert(code); }}>
          <Icon /><span>{name}<small>{code.split(/\s/, 1)[0]}</small></span>
        </Button>
      ))}
    </div>
  </Modal>;
}
