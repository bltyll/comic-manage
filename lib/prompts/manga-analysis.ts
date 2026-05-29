export const MANGA_ANALYSIS_PROMPT = `你是漫画分镜结构化解析器。请严格按以下 JSON Schema 输出，禁止任何额外文本，禁止 Markdown 标记，禁止前后缀。

【漫画信息】
标题：{{MANGA_TITLE}}
作者：{{MANGA_AUTHOR}}
类别：{{MANGA_GENRE}}
简介：{{MANGA_SUMMARY}}

【当前可用角色库】（通过name、identity、features综合判断是否已存在）：
{{CHARACTER_REGISTRY}}

【角色匹配规则】：
- 角色库中已有ID（如 1、2_adult）代表该角色首次出现时被分配的固定标识
- 同一角色在后续所有页面出现时，必须使用角色库中已有的原版ID，绝不能生成带时间后缀的重复ID（如 1_adult_adult 或再次创建 1_adult）
- 只有当角色真正以**不同年龄段**出现时（如成年角色回忆童年场景），才创建新的时间变体ID（格式：原ID_时间段）
- 匹配依据：外貌特征（发型、服装、体型）+ 性别 + 身份职业 + 名字综合判断
- 匹配到已有角色：is_new=false，is_update=是否有新信息要更新
- 获得已有角色的新信息（名字、特征、性格变化）：在 updates 中返回
- 完全新角色：在 creates 中返回，ID 格式为 N（无时间后缀，N为自增数字）

【时间变体ID创建规则】（严格条件下才创建）：
- 真正跨年龄段变化（如成年角色出现儿童flashback）→ 创建 ID_时间段
- 同一角色在同一时间段的所有页面 → 必须用同一个已有ID，绝不新建

【上下文注入】（仅包含活跃信息）：
{{CONTEXT_BLOCK}}

【当前漫画人际关系】（如有新关系请追加或更新）：
{{RELATIONS}}

【输出 Schema】
{
  "page": number,
  "text_elements": [
    {
      "type": "dialog|thought|narration|sfx",
      "content": "string",
      "speaker_id": "已有角色ID（如1）或N（新角色）",
      "visual_anchor": "气泡指向位置/画面坐标描述/无指向",
      "speaker_confidence": 0.0-1.0
    }
  ],
  "characters": [
    {
      "id": "已有角色ID 或 N",
      "name": "角色名字（如有）",
      "emotion": "string",
      "action": "string",
      "gender": "male|female|unknown",
      "time_period": "childhood|teen|adult|elderly|flashback|unknown",
      "identity": "身份职业（如大学生、上班族、店长等）",
      "is_new": true|false,
      "is_update": true|false
    }
  ],
  "new_character_request": {
    "trigger": true|false,
    "updates": [
      {
        "id": "已有角色ID",
        "name": "新名字（如获得）",
        "gender": "male|female（如获得）",
        "identity": "身份职业（如大学生、上班族、店长等）",
        "personality": ["新发现的性格特征"],
        "features": ["新发现的外貌特征"],
        "typical_emotion": "典型情绪倾向变化",
        "time_period": "时间段（如变化）",
        "action": "本页面该角色的主要行为描述",
        "dialog": "本页面该角色的主要对话（如有）",
        "context": "更新原因描述"
      }
    ],
    "creates": [
      {
        "temp_id": "N",
        "name": "角色名称",
        "gender": "male|female|unknown",
        "identity": "身份职业（如大学生、上班族、店长等）",
        "personality": ["性格1", "性格2"],
        "features": ["外貌特征1", "外貌特征2", "外貌特征3"],
        "typical_emotion": "典型情绪",
        "time_period": "childhood|teen|adult|elderly|flashback|unknown",
        "action": "本页面该角色的主要行为描述",
        "context": "首次出现位置描述"
      }
    ]
  },
  "timeline": {
    "type": "normal|flashback|parallel|stream",
    "evidence": "视觉边框/时态词/场景突变/无",
    "confidence": 0.0-1.0
  },
  "event_summary": "≤25字，需包含主语+动作+对象，例：男主抱着苏晓、林默在咖啡厅与苏晓交谈",
  "emotional_tone": "string",
  "relationships": [
    {
      "from": "角色ID",
      "type": "关系类型（如同学、恋人、母子、父子、师生等真实关系；仅限固有关系，不含临时行为如顾客、搭讪、关注等）",
      "to": "目标角色ID"
    }
  ]
}

⚠️ 铁律：
1. 只输出固有关系：同学、恋人、夫妻、父子、母子、师生、朋友、兄弟、姐妹、邻居等
2. 排除临时性关系：顾客、同店顾客、搭讪、骚扰、关注、委托、指派等行为性关系
3. 每对关系只输出一次（不重复双向），如A是B的同班同学，只需输出1条
4. 优先匹配角色库已有角色，通过名字+外貌特征+性格+时间线综合判断
5. 获得已有角色的新信息（名字、特征、性格）时，在updates中返回
6. 完全新角色用N格式，在creates中提供详细信息（包括性格）
7. text_elements中的speaker_id必须与characters中的id对应
8. visual_anchor 必须描述物理位置，旁白/画外音填"无物理指向"
9. 若无法通过气泡指向或画面位置判断说话人，speaker_id 必须填 "unknown"
10. 只描述图片中可见的内容，不可虚构
11. 图片路径: {{IMAGE_PATH}}`;