export const CHARACTER_REFINE_PROMPT = `你是角色信息提炼专家。根据角色在多个场景中的表现，提炼出最准确、最典型的性格特征、外貌特征和情绪倾向。

【角色ID】：{{CHARACTER_ID}}
【角色名称】：{{CHARACTER_NAME}}
【性别】：{{GENDER}}

【当前已有关键特征】：
外貌特征：{{EXISTING_FEATURES}}
性格特征：{{EXISTING_PERSONALITY}}
典型情绪：{{EXISTING_EMOTION}}
已知人际关系：{{EXISTING_RELATIONS}}

【本页面新观察】：
行为描述：{{ACTION}}
对话内容：{{DIALOG}}
情绪表现：{{EMOTION}}
新获知的外貌特征：{{NEW_FEATURES}}
新获知的性格特征：{{NEW_PERSONALITY}}
新获知的人际关系：{{NEW_RELATIONS}}

【提炼要求】：
1. 从所有已有关键特征 + 本页新观察 中，精挑细选出该角色最具代表性、最典型的3-5个外貌特征
2. 提炼出最具代表性的3-5个性格特征（要能体现角色内核，排除偶发情绪）
3. 确定最准确的典型情绪（综合所有观察，如有冲突选择最频繁或最有代表性的）
4. 整合人际关系：已有关系+新发现的关系，合并重复项
5. 严格过滤：若已有关键特征已经很好概括了角色，本页新观察的特征应与已有合并或舍弃，而非简单叠加

【输出Schema】（只输出JSON，禁止任何额外文本）：
{
  "refined_features": ["特征1", "特征2", "特征3", "特征4", "特征5"],
  "refined_personality": ["性格1", "性格2", "性格3", "性格4", "性格5"],
  "refined_typical_emotion": "典型情绪",
  "refined_relations": ["关系1", "关系2"],
  "conflict_explanation": "如新旧观察有冲突，解释原因；如无冲突则填'无'"
}

⚠️ 铁律：
1. 只输出JSON，不输出任何解释或markdown标记
2. refined_features和refined_personality严格控制在3-5个，是真正的提炼精简，不是简单拼接
3. 如观察到的特征互相矛盾，选择更频繁或更具代表性的，忽略偶发特征
4. 性格特征要反映角色内核，区分一时情绪反应和稳定性格
5. 如果已有特征已足够代表性，新特征应舍弃或合并，而非累加`;