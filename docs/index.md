<div class="ae-hero" markdown>
<p class="ae-kicker">Analog Electronics · Field Notes 01–30</p>

# 模拟电子技术 <span>30 天</span><span>双轨自学指南</span> { #模拟电子技术-30-天双轨自学指南 }

<p class="ae-lead">从读懂第一张电路图开始，学会判断晶体管的工作状态，计算放大倍数，解释波形为什么会失真。</p>

<div class="ae-hero__actions">
<a class="ae-start" href="sprint/week-1/#day-1">开始 Day 1　→</a>
<a class="ae-route" href="学习路线与使用方法/">先看学习路线</a>
</div>

<div class="ae-metrics" aria-label="课程规模">
<div class="ae-metric"><strong>30 天</strong><span>连续冲刺路线</span></div>
<div class="ae-metric"><strong>23.4 h</strong><span>含两次模拟面试</span></div>
<div class="ae-metric"><strong>7+1 章</strong><span>主教材与频域工具</span></div>
</div>
</div>

<div class="ae-path-grid">
<div class="ae-path"><b>01 · 冲刺轨</b><p>每天 45～60 分钟，按周复习，完成计算、口述和自测。</p></div>
<div class="ae-path"><b>02 · 深入轨</b><p>按章阅读教材，从电路图推导公式，再用实验检验结论。</p></div>
<div class="ae-path"><b>03 · 对话学习</b><p>把仓库克隆到本机，让学习助手批改答案、安排复习或模拟面试。</p></div>
</div>

<div class="ae-signal-chain" aria-label="模拟信号链">
<span>信号源 / 传感器</span><i aria-hidden="true">→</i><span>偏置与保护</span><i aria-hidden="true">→</i><span>模拟放大 / 滤波</span><i aria-hidden="true">→</i><span>负载与驱动</span>
</div>

电源与接地贯穿各级，提供能量、参考电位和电流回路。

## 现在开始

初次接触模电，可以从[第 1 章](guide/01-最小电路基础.md)按顺序读。准备面试时，按当天安排做题，遇到难点再回教材查推导。

## 30 天冲刺

- [第 1 周：电路定律、等效电路与 RC 暂态](sprint/week-1.md#day-1)（第 1～7 天）
- [第 2 周：二极管、BJT 与 MOSFET](sprint/week-2.md#day-8)（第 8～14 天）
- [第 3 周：放大器的偏置、增益与失真](sprint/week-3.md#day-15)（第 15～21 天）
- [第 4 周：运放、反馈、功放与电源](sprint/week-4.md#day-22)（第 22～30 天）

## 先试一道题

**电阻加倍，电容充到同一电压要多久？** 图中的电容从 0 V 开始充电，电源保持 5 V。先猜一猜，电阻从 1 kΩ 改成 2 kΩ 后，曲线上哪个位置会变，哪个量保持不变？

<figure class="ae-figure-frame" markdown="1">
![一阶 RC 充电电路及电容电压随时间变化的曲线](assets/figures/rc-transient.svg){ .ae-figure }
<figcaption markdown="1">[打开 RC 实验](labs/rc-step-response.html)，保留第一条曲线，再把电阻改为 2 kΩ。用游标比较两次充到 3.16 V 的时刻。</figcaption>
</figure>

<details markdown="1">
<summary>核对答案与推导</summary>

所需时间加倍，最终电压仍为 5 V。电容充电时 $v_C(t)=5(1-e^{-t/(RC)})$。当 $t=RC$ 时，电压约为 3.16 V。取 $C=100\,\mu\mathrm F$，两次分别需要约 0.10 s 和 0.20 s。

电阻增大，初始电流减小，充电变慢。达到直流稳态时，理想电容支路电流为零，电阻上没有压降。[从电流守恒推导充电曲线](guide/01-最小电路基础.md#7-p0一阶-rc-暂态)

</details>

## 完整教材

以传感器为例，先确定信号有多小，再判断需要放大多少、滤掉哪些频率，以及输出能否驱动负载。

- [第 1 章　电路分析基础](guide/01-最小电路基础.md)　怎样选参考方向、列方程、求暂态响应？
- [第 2 章　二极管与半导体基础](guide/02-二极管与半导体基础.md)　二极管何时导通，怎样改变波形？
- [第 3 章　BJT 与 MOSFET](guide/03-BJT与MOSFET.md)　怎样从端电压判断工作区，求静态工作点？
- [工具章　交流、相量与频域分析](guide/03A-交流相量与频域工具.md)　怎样从时域波形读出幅值与相位？
- [第 4 章　基本放大电路](guide/04-基本放大电路.md)　接入负载后，增益和摆幅怎样变化？
- [第 5 章　运算放大器](guide/05-运算放大器.md)　什么时候可以用虚短和虚断？
- [第 6 章　反馈与频率响应](guide/06-反馈与频率响应.md)　负反馈为什么也可能引起振荡？
- [第 7 章　差分、功放与电源](guide/07-差分功放与电源.md)　怎样抑制共模信号、驱动负载并稳定供电？

**深入选学**　[二阶滤波与文氏桥振荡](guide/08-滤波与振荡.md) · [选型、测量与噪声](guide/09-选型测量与噪声.md)

## 面试与练习

- **动笔计算**　[88 道练习题](exercises/练习题.md) · [详细解答](exercises/详细解答.md)
- **练习口述**　[70 个问题与追问、10 篇示范回答](interview/高频问题与追问.md)
- **计时面试**　[模拟一 · 20 分钟](interview/两套模拟面试.md#2-模拟一20-分钟诊断型100-分) · [模拟二 · 25 分钟](interview/两套模拟面试.md#3-模拟二25-分钟压力型100-分) · [评分标准](interview/评分标准.md)
- **随时查阅**　[一页公式表](cheatsheets/一页公式表.md) · [典型电路](cheatsheets/典型电路速查.md) · [术语与缩写](cheatsheets/术语与缩写.md)

## 交互实验

按题设打开实验，先预测结果，再改一个参数。选择「保留曲线」可以对照前后的波形。「恢复题设」会清除对照，回到这道题的初始条件。

- **器件与波形**　[RC 阶跃](labs/rc-step-response.html) · [二极管整流、限幅与钳位](labs/diode-waveforms.html) · [BJT 负载线](labs/bjt-load-line.html)
- **放大电路**　[源与负载](labs/transistor-amplifier.html) · [共射偏置与摆幅](labs/ce-bias.html?case=A-02) · [故障诊断](labs/ce-bias.html?case=A-11)
- **运放与反馈**　[运放输出限制](labs/opamp-feedback.html?case=O-12) · [施密特触发器](labs/schmitt-trigger.html) · [辨认反馈组态](labs/feedback-topologies.html) · [环路稳定性](labs/bode-stability.html)
- **差分级与电源**　[差分对与失配](labs/differential-pair.html) · [整流、滤波与稳压](labs/rectifier-filter.html)

## 两种学习方式

在网页上可以阅读、做题、核对答案和操作实验，进度由自己记录。想通过对话练习，可以把仓库克隆到本机，按[学习助手使用说明](assistant/使用学习助手.md)开始。助手可以批改答案、模拟面试，学习记录保存在本机的 `.learning/` 目录中。

## 依据与可选参考

完成 30 天学习所需的讲义、题目和解答都在站内。进一步阅读可参考 [MIT OCW 6.002 Circuits and Electronics](https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/)、[MIT OCW 6.101 Introductory Analog Electronics Laboratory](https://ocw.mit.edu/courses/6-101-introductory-analog-electronics-laboratory-spring-2007/pages/syllabus/)、[Analog Devices University 教程](https://wiki.analog.com/university/courses/tutorials/index)和 [ADI《Op Amp Applications Handbook》](https://www.analog.com/en/resources/technical-books/op-amp-applications-handbook.html)。
