from pathlib import Path
import sys
from copy import deepcopy
from docx import Document
from docx.oxml import OxmlElement
from docx.shared import Pt
from docx.oxml.ns import qn
root=Path(__file__).resolve().parent.parent
source=Path(sys.argv[1]) if len(sys.argv)>1 else root/'references/冰箱食材管理产品立项.docx'
doc=Document(source)
texts={
0:'鲜有数｜今天先吃什么',
1:'冰箱食材管理产品立项演讲稿　约 2—3 分钟',
2:'各位好。今天我代表七人小组，介绍鲜有数。我们想解决两件日常小事：买回一袋菜，录入太麻烦；放进冰箱后，又忘了还有几天到期。',
3:('一、录入怎么更方便？','目标用户是自己买菜、希望少忘记少浪费的个人。买菜回来，拍一张购物小票，就能生成一份可编辑的食材清单，不用逐件填写。比如番茄、牛奶、菠菜和鸡蛋，可以一次核对名称、数量和分区，再整批确认入库；购物袋等非食材项排除展示。小票上的购买日期和食品到期日分开记录，到期日按包装核对，拿不准可先留空，之后补好。'),
4:('二、提醒要告诉用户什么？','重点不是“到了提醒时间”，而是“食材还有几天到期”。例如每天十二点汇总显示：菠菜还有 1 天到期，牛奶还有 2 天到期；时间与提前天数可调整。未知日期标为待核对，已过期单列。点“吃完了”，该批食材从提醒和清单同步移除，还可以撤销；点“我知道了”，只收起提醒。我们核对过，“有菜”和“鲜存”也提供小票录入、临期提醒等能力，所以不把单一功能称为独有。鲜有数着重把整批核对、到期倒计时和吃完同步连起来，验证这组体验能否更省事。'),
5:('三、怎么开发和协作？','七人里，一人负责产品，一人负责设计，前后端各两人，一人负责测试和数据。先做可操作原型，再完成移动端识别、存储与通知服务，邀请用户小范围试用。当前演示已支持本机小票文字识别和共享库存；提醒展示的是预览样式，不代表已经接入手机系统通知。'),
6:('四、首版怎么验收、继续迭代？','首版优先验收两个核心点：一张小票能否方便地生成并确认清单；用户能否一眼看清剩余天数，并在吃完后同步库存。记录完成一次录入所用时间、字段修改次数、漏记情况与提醒后的处理动作，再决定先改识别还是提醒。菜谱等延伸能力放在基础体验之后，减少浪费的效果留给真实试用验证。'),
7:'谢谢大家。'
}
for i,value in texts.items():
 p=doc.paragraphs[i]
 templates=[deepcopy(r._r.rPr) if r._r.rPr is not None else None for r in p.runs]
 for r in list(p._p):
  if not r.tag.endswith('}pPr'):p._p.remove(r)
 if isinstance(value,tuple):
  heading,body=value
  for text,idx,bold in [(heading,0,True),('\n',1,None),(body,2,None)]:
   r=p.add_run(text)
   if idx<len(templates) and templates[idx] is not None:r._r.insert(0,deepcopy(templates[idx]))
   if bold:r.bold=True
 else:
  r=p.add_run(value)
  if templates and templates[0] is not None:r._r.insert(0,deepcopy(templates[0]))
# Use the installed MiSans family explicitly so the renderer and Word agree on Chinese glyphs.
for index, paragraph in enumerate(doc.paragraphs):
 for run in paragraph.runs:
  family='MiSans Heavy' if index==0 else 'MiSans'
  run.font.name=family
  fonts=run._r.get_or_add_rPr().find(qn('w:rFonts'))
  for attribute in ['ascii','hAnsi','eastAsia','cs']:fonts.set(qn('w:'+attribute),family)
# Existing paragraph and section formatting is retained; output is a separate copy.
out=root/'landing/deliverables/鲜有数_立项提案_成品.docx';doc.save(out)
print(out)
print('Characters',sum(len(p.text) for p in doc.paragraphs))
