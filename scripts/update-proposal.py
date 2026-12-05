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
0:'鲜有数｜我家的冰箱，新鲜心里有数',
1:'冰箱食材管理产品立项演讲稿　约 3 分钟',
2:'各位好。鲜有数想帮经常买菜做饭的人，记清冰箱里有什么、每一份还有几天到期。高频补货、保质期各异，需要逐批管理。',
3:('一、先让用户认出自己家的冰箱。','用户上传冰箱照片，确认品牌和型号，再通过索引查找对应模型。模型库规划覆盖约三千个品牌型号，资源按需下载并缓存；没有同款时，先选择接近的通用布局，不阻碍记录食材。当前原型只有一款三维示例和三种布局，上传照片并不等于已经自动生成了真实三维模型。'),
4:('二、录入轻松，里面放的是自己的食材。','拍食材、说一句话，或者拍一张购物小票，都进入可核对清单。小票可一次带回多样食材，购物袋等非食材项会排除。名称、数量、分区核对后一起入库；到期日对照包装填写，不能从购买日猜期限。App 打开的冰箱按实际记录展示每批食材，新增、吃完和撤销会同步更新，不再使用一张固定食材图片代替用户的库存。'),
5:('三、每一批都有自己的正数剩余天数。','两次买的牛奶保留两批，各有数量和到期日。界面显示“还有 1 天”“还有 5 天”，让常买常补的人直接知道先吃哪份。当天显示“今天到期”，过期单独写“已过期 N 天”，不出现负数；日期不清楚则留为待核对。点“吃完了”，只更新对应批次，清单和提醒一起变化，误操作可撤销。'),
6:('四、人群与首版验证怎么做？','首轮重点招募三十到五十五岁、经常承担家庭采购的人，同时邀请五十五到六十五岁用户验证大字、语音和少步骤操作。这是招募假设，使用上不限制年龄。七人团队先验收自家冰箱设置、小票批量核对、真实库存同步和独立日期，再观察不同年龄用户的完成时间、漏记和改错情况。模型库、跨设备同步和系统通知逐步接入。'),
7:'让常买常补的人，少记一点，心里更有数。谢谢大家。'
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
doc.core_properties.title='鲜有数：我家的冰箱，新鲜心里有数'
out=root/'landing/deliverables/鲜有数_立项提案_成品.docx';doc.save(out)
print(out)
print('Characters',sum(len(p.text) for p in doc.paragraphs))
