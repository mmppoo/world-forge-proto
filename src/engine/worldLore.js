/**
 * 活世界叙事与文明演化引擎（worldLore.js）
 *
 * - 8 条逆天暗法则专属文明异变档案（畸变宗门 / 畸变老祖 / 纪年史诗 / 踩坑播报 / 破律高光 / 点名活人的天道抉择）
 * - 15 片特色疆域地貌库（每界生成 5 大特色疆域）
 * - 3 位活生生本土护界老祖生成器 + 封门发育逐段成长演化器
 * - 48 张高质量古风修仙异界遭遇事件卡（绝不剧透暗法则，暗藏伏笔，支持动态嵌入本界真实地名、宗门与老祖！）
 */

import { DARK_LAW_BY_ID, LAW_IDS, styleForLaw } from './laws.js';
import { createRng } from './yidaoKernel.js';

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length) % arr.length];

// =========================================================================
// 1. 8 条逆天暗法则专属文明异变档案
// =========================================================================
export const DARK_LAW_LORE = {
  ni_dan_du: {
    sectName: '枯药魔教',
    sectRank: '本界丹道霸主',
    sectTrait: '号称悬壶济世，炼出的每一炉九转回春丹里都暗藏焦骨黑炎，专毒贪生怕死的外来修士。',
    guardian: {
      name: '蚀骨丹尊 · 陆沉舟',
      title: '蚀骨丹尊',
      sectName: '枯药魔教',
      sanctuaryName: '百草枯骨渊',
      law: 'pill',
      styleId: 'poison_pill',
      treasureName: '九幽焦骨丹鼎',
      backstory: '本是药王谷悬壶仁医，亲历全谷服仙丹惨死后彻底疯魔，干脆以万枯骨入炉，把“救命丹”炼成催命符。',
      quote: '「域外客，看你脸色发白，要不要尝尝老夫亲手炼的回春仙丹？咽下去，保你五脏开花！」',
      defeatQuote: '「哈哈哈……你竟识破丹毒反喂给我？好手段，老夫这身枯骨今日算是服了！」',
    },
    chronicleBeats: [
      '【第 {y1} 仙年 · 丹炉生黑烟】药王谷开炉炼九转回春丹，开盖刹那竟涌出焦苦黑雾，三百内门弟子服丹疗伤全数七窍流黑血而亡。',
      '【第 {y2} 仙年 · 枯药魔教崛起】疯医【陆沉舟】踏着药王谷尸骸创立「枯药魔教」，立下毒规：凡受伤求丹者，丹越贵死越快！',
      '【第 {y3} 仙年 · 百草枯骨成圣地】蚀骨丹尊借暗律证道，方圆千里药田皆化暗紫，坊市丹铺满街飘着苦腥焦气。',
    ],
    prodigyChoice: {
      title: '天道抉择 · 寒门药童勘破丹毒',
      prompt: '枯药谷出身的寒门药童【林墨】在废丹渣里熬出解毒偏方，正欲偷偷传给世人，你将如何落子？',
      options: [
        { id: 'smite_prodigy', name: '天火灭口，绝其后患', desc: '一道无名天火焚尽药庐，蚀骨丹尊趁势吞其丹方，护界老祖战力 +9%' },
        { id: 'corrupt_hound', name: '点化林墨为护界鹰犬', desc: '赐其半缕天威改投圣地巡山，界内巡界暗险加剧且初始天道权柄 +0.5' },
        { id: 'allow_preach', name: '放任传道，反哺灵脉', desc: '苍生百草兴旺、香火暴涨，本界萃取收益率 +0.09x' },
      ],
    },
    deathBroadcast: '【天道实况】域外客「{name}」负伤后图省事吞下一枚回春仙丹，药力刚入丹田便炸出滚滚黑炎！他瞪大双眼抠着喉咙跪倒客栈，临死在界碑刻下血字：「别吃这世界的丹药！药是毒！」——其押金四成五已化作甘霖反哺界心！',
    counterHighlight: '你捏碎一枚焦苦黑丹嗅出玄机——这方天地的药理竟是倒着长的！你当即断绝服丹改走吐纳，更反手将三枚九转补气丹揉成绝命暗毒，专等见了护界老祖开局便喂他咽下去！',
  },

  ni_feng_jie: {
    sectName: '断剑古宗',
    sectRank: '剑冢霸主',
    sectTrait: '满山弟子全使无锋钝铁与木剑，见了亮锋利剑反倒大笑，只等对手抢先劈出重剑自震碎脉。',
    guardian: {
      name: '折锋剑祖 · 谢无归',
      title: '折锋剑祖',
      sectName: '断剑古宗',
      sanctuaryName: '万剑葬锋台',
      law: 'sword',
      styleId: 'sword_rush',
      treasureName: '葬锋残剑匣',
      backstory: '昔年一剑斩断天柱却遭天道反噬震碎右臂，从此亲手折断宗门七千宝剑，专候狂妄外敌先出杀招自取其辱。',
      quote: '「拔剑啊！你那把神兵利器不就是用来抢先手砍人的吗？来，朝老夫脑门上狠狠劈第一剑！」',
      defeatQuote: '「竟用轻招卸了天道逆锋印再反手破我？好一个藏拙的剑道大家！」',
    },
    chronicleBeats: [
      '【第 {y1} 仙年 · 千剑齐折】剑道魁首【谢无归】试剑问天，第一剑刚劈出便遭天穹倒卷剑气反震断臂，满山灵剑寸寸齐折！',
      '【第 {y2} 仙年 · 断剑古宗立威】谢无归改立「断剑古宗」，下令门人弃锋使钝，凡抢出重剑者必遭天罚反噬。',
      '【第 {y3} 仙年 · 葬锋台悬天】万剑葬锋台升起千柄锈剑虚影，风过处金铁悲鸣，剑修踏入此界莫不胆寒。',
    ],
    prodigyChoice: {
      title: '天道抉择 · 剑冢废徒悟出柔剑',
      prompt: '断剑崖杂役弟子【陈砚】竟从断剑鸣声里悟出“先守后破”的卸锋剑意，若任其外传恐破逆锋暗律：',
      options: [
        { id: 'smite_prodigy', name: '剑气反噬，镇杀废徒', desc: '引葬锋台杀意将其绞杀，折锋剑祖吞其剑意，护界老祖战力 +9%' },
        { id: 'corrupt_hound', name: '收为葬锋台执剑使', desc: '令其镇守山路拦截域外剑修，界内巡界暗险加剧且初始天道权柄 +0.5' },
        { id: 'allow_preach', name: '任其开坛，催旺剑脉', desc: '剑道气象大盛反哺世界本源，萃取收益率 +0.09x' },
      ],
    },
    deathBroadcast: '【天道实况】域外狂客「{name}」仗着神兵锋利，照面便抢出一记开山重斩！天穹千柄断剑虚影齐鸣反卷，护体灵光连同心脉当场炸碎！临死刻碑怒骂：「哪有抢先手先砍死自己的道理？！」——押金四成五已归界心！',
    counterHighlight: '你指尖抚过断剑残纹，瞬间看穿这方天地“枪打出头锋”的恶毒法则！你反手将出招首手压稳蓄势，卸掉逆锋反震印后再倾力反杀，每一招反而借到天道空锋加成！',
  },

  jue_ling_chao: {
    sectName: '潮汐玄宫',
    sectRank: '灵海执掌者',
    sectTrait: '建在灵气枯荣交界的大裂谷上，门人皆修“藏灵龟息”，专挑灵潮抽干那刻群起绞杀法力见底的敌人。',
    guardian: {
      name: '枯潮圣母 · 沈沧澜',
      title: '枯潮圣母',
      sectName: '潮汐玄宫',
      sanctuaryName: '归墟绝灵崖',
      law: 'space',
      styleId: 'space_phantom',
      treasureName: '定潮聚灵珠',
      backstory: '原是南海逐浪散修，三次濒死于灵潮骤枯，反在绝境里炼出十二口藏灵穴窍，如今坐镇绝灵崖吞吐一界地脉。',
      quote: '「数数时辰吧，域外小辈！再过一息灵潮退尽，看你拿什么撑住你那身可笑的护体仙盾！」',
      defeatQuote: '「怎么可能……灵潮抽空刹那你反倒法力暴涨？你竟偷学了我玄宫藏灵诀！」',
    },
    chronicleBeats: [
      '【第 {y1} 仙年 · 灵海初退】大地灵脉忽然如海水般倒卷回地心，百万修士行功走火，山河间每隔数息便堕入死寂枯灵期。',
      '【第 {y2} 仙年 · 潮汐玄宫称尊】女修【沈沧澜】创「藏灵归窍法」，在归墟绝灵崖筑起潮汐玄宫，执掌一界潮汐节律。',
      '【第 {y3} 仙年 · 巨兽吐息】天穹星辉随灵潮明灭，不懂节律的外来者每到第四步便气海空空，沦为玄宫猎物。',
    ],
    prodigyChoice: {
      title: '天道抉择 · 观潮渔夫画成潮汐图',
      prompt: '绝灵崖下的老渔夫【许老三】凭潮声画出精准的《枯灵时刻表》，引来无数散修争抢抄录：',
      options: [
        { id: 'smite_prodigy', name: '暗潮吞舟，毁图灭口', desc: '绝灵暗潮卷走渔舟，枯潮圣母独掌节律，护界老祖战力 +9%' },
        { id: 'corrupt_hound', name: '册封许老三为引潮人', desc: '收编其为圣地耳目，专门放假潮信坑人，巡界暗险加剧且权柄 +0.5' },
        { id: 'allow_preach', name: '听任流传，稳固灵海', desc: '灵脉吞吐愈发雄浑，本界萃取收益率 +0.09x' },
      ],
    },
    deathBroadcast: '【天道实况】域外客「{name}」正与强敌拼得难解难分，恰逢第四息绝灵潮骤退！满身护盾与法力眨眼被抽去六成，当场被一戟挑穿！临死刻碑哀嚎：「法力突然蒸发了，这界会吸蓝！」——押金四成五已归界心！',
    counterHighlight: '你掐指默数灵潮涨落四息之数，终于摸清地脉回吸的破绽！以后每逢绝灵潮退，你不仅能留窍护住气海，还能反吸回流灵气，平白多攒法力与一格杀招真气！',
  },

  zhe_shou_dao: {
    sectName: '白发仙庭',
    sectRank: '急功速成圣地',
    sectTrait: '满门全是十七八岁便须发皆白的“少年老祖”，人人修为暴涨如坐火箭，却无一活过甲子，死后化作灵骨养阵。',
    guardian: {
      name: '白发岁君 · 温如玉',
      title: '白发岁君',
      sectName: '白发仙庭',
      sanctuaryName: '朝暮枯荣台',
      law: 'time',
      styleId: 'karma_reckon',
      treasureName: '燃寿青铜漏',
      backstory: '二十岁便结成元婴的绝世奇才，却在三十岁生辰夜惊觉寿元将尽，遂以全城凡人寿数续命，笑看外客贪快坐化。',
      quote: '「多闭几次死关吧！这儿修一天抵外面三天，等你修成绝顶走出洞府，正好直接躺进棺材！」',
      defeatQuote: '「你竟找到了枯泉洗去折寿厄，还敢反烧十八年寿元强压我一头……真是个疯子！」',
    },
    chronicleBeats: [
      '【第 {y1} 仙年 · 朝荣暮枯】山野青草晨发暮枯，凡人二十即生华发；众修惊喜发觉打坐一日抵得往昔两日，疯狂闭死关。',
      '【第 {y2} 仙年 · 洞府白骨潮】短短百年，十万闭关冲境的修士在洞府里活活老死坐化，白发奇才【温如玉】踏骨建「白发仙庭」。',
      '【第 {y3} 仙年 · 燃寿成风】整个世界弥漫着诡异的急躁与衰老，贪图速成的外客往往未见老祖先成枯骨。',
    ],
    prodigyChoice: {
      title: '天道抉择 · 枯泉惊现延寿清露',
      prompt: '荒村少年【周小安】放羊时误跌古枯泉，满头白发竟重转乌黑，消息正传遍五域：',
      options: [
        { id: 'smite_prodigy', name: '地裂封泉，掩埋真相', desc: '崩塌山崖填死枯泉，白发岁君独占岁轮，护界老祖战力 +9%' },
        { id: 'corrupt_hound', name: '赐少年岁印守枯泉', desc: '以枯泉为饵诱杀寻药外客，巡界暗险加剧且初始权柄 +0.5' },
        { id: 'allow_preach', name: '任泉水泽世，滋养众生', desc: '生灵繁盛灵气大涨，本界萃取收益率 +0.09x' },
      ],
    },
    deathBroadcast: '【天道实况】域外客「{name}」尝到双倍修炼甜头后贪心连闭死关，破关推门那一瞬竟化作满头雪白的枯瘦老鬼，一口气没接上当场坐化！碑上只剩歪斜四字：「修炼吃寿！」——押金四成五已入界心！',
    counterHighlight: '你掬起一捧古枯泉水洗去眉心衰气，瞬间顿悟这折寿天道的反制法门——既然天道准许拿寿元换修为，那便由我亲手燃去十八年寿元，瞬间破境反压这群土著老魔！',
  },

  dao_guo_lv: {
    sectName: '逆流道宫',
    sectRank: '因果怪杰宗门',
    sectTrait: '宫门建在倒流瀑布之巅，门下弟子打架全爱先挨一拳再还手，谁抢先出手谁反倒手软脚软。',
    guardian: {
      name: '倒果道尊 · 莫问先',
      title: '倒果道尊',
      sectName: '逆流道宫',
      sanctuaryName: '悬瀑倒果亭',
      law: 'karma',
      styleId: 'karma_reckon',
      treasureName: '逆因琉璃秤',
      backstory: '天生愚钝出招永远慢人半拍，受尽耻笑，却在倒果暗律降世那天成了天下无敌——别人打他不痛不痒，他慢半拍一掌拍死八大宗主。',
      quote: '「你先打！千万别客气，拿出你最快最狠的绝招先往老夫脸上招呼，等会儿老夫再慢慢还你一巴掌！」',
      defeatQuote: '「好小子，竟比老夫还能忍，故意卖个破绽让老夫先出手……栽了，栽得彻底！」',
    },
    chronicleBeats: [
      '【第 {y1} 仙年 · 溪水倒流】雷声先于电光响彻天际，落叶逆风飞回枝头，一切先出手者威力骤减近半。',
      '【第 {y2} 仙年 · 钝剑斩群雄】出招最慢的蠢徒【莫问先】一战连败七大快剑手，顺势创立「逆流道宫」，号称后发天下无敌。',
      '【第 {y3} 仙年 · 悬瀑成圣地】倒果道尊高坐倒流瀑布之下，专候那些迷信先手压制的域外天骄上门送死。',
    ],
    prodigyChoice: {
      title: '天道抉择 · 盲眼说书人道破后发玄机',
      prompt: '茶楼里的盲眼说书人【阿瞎】把“先手吃亏、后手翻倍”的古怪规律编成评书到处唱，引得外来客驻足细听：',
      options: [
        { id: 'smite_prodigy', name: '禁言雷劈，封锁茶楼', desc: '一道闷雷震碎茶棚，倒果道尊威望独尊，护界老祖战力 +9%' },
        { id: 'corrupt_hound', name: '点化阿瞎改唱假评书', desc: '教他专吹先手无敌误导外客，巡界暗险加剧且初始权柄 +0.5' },
        { id: 'allow_preach', name: '任其传唱，汇聚红尘愿力', desc: '因果红尘丝线密布反哺界心，萃取收益率 +0.09x' },
      ],
    },
    deathBroadcast: '【天道实况】域外天骄「{name}」凭绝世身法抢尽先手连轰三记杀招，砸在老祖身上却绵软无力！反被对手慢悠悠后手一巴掌拍成血雾！临死刻碑：「别抢先手！这界因果是倒的！」——押金四成五已归界心！',
    counterHighlight: '看着瀑布倒流、听着先雷后电，你猛地一拍大腿——原来这界专坑抢先手的愣头青！你立刻把招序改成先守后杀，借这倒果天威把后手反击威力一口气推上巅峰！',
  },

  wei_dao_zong: {
    sectName: '太玄金阙仙宗',
    sectRank: '表面第一正道仙宗',
    sectTrait: '雕梁画栋、灵脉最肥，对新入门的外来天才百般恩宠，暗地里整座山门就是一座专抽元婴道基的活人血祭炉！',
    guardian: {
      name: '血炉掌教 · 司徒明光',
      title: '血炉掌教',
      sectName: '太玄金阙仙宗',
      sanctuaryName: '金阙血祭大殿',
      law: 'blood',
      styleId: 'blood_frenzy',
      treasureName: '万魂鎏金香炉',
      backstory: '对外是慈眉善目的正道魁首，私下里每收一个惊才绝艳的域外真传，就在他突破元婴那夜开启血炉抽干道基炼成延寿血丹。',
      quote: '「乖徒儿，为师倾尽宗门资源养你到今日，怎么，连借你一身道基给师父炼炉丹都不肯？」',
      defeatQuote: '「逆徒！你竟敢在香炉底下反刻夺阵符，连我的血傀都反过来咬我？！」',
    },
    chronicleBeats: [
      '【第 {y1} 仙年 · 金阙开山】「太玄金阙仙宗」拔地而起，广发仙帖收徒，声称凡天骄拜入皆享超额灵脉供奉。',
      '【第 {y2} 仙年 · 消失的真传】三百余名惊艳绝伦的核心真传在闭关冲元婴后人间蒸发，大殿香炉灰里偶现域外玉牌碎屑。',
      '【第 {y3} 仙年 · 血炉大成】血炉掌教【司徒明光】端坐万丈仙宫，笑迎天下贪图资源的外来英才自投罗网。',
    ],
    prodigyChoice: {
      title: '天道抉择 · 扫地老道撞破血炉密室',
      prompt: '金阙仙宗杂役老道【张跛子】夜里倒香灰时摸出域外真传的半块碎玉，正惶恐欲逃出山门：',
      options: [
        { id: 'smite_prodigy', name: '血炉炼魂，永绝走漏', desc: '血炉吞噬其神魂，血炉掌教魔功更进一层，护界老祖战力 +9%' },
        { id: 'corrupt_hound', name: '魔种入脑，放其下山演戏', desc: '令其装成求救者把外客引回血阵，巡界暗险加剧且初始权柄 +0.5' },
        { id: 'allow_preach', name: '暂且放过，大开山门广纳香火', desc: '仙宗声威席卷五域，本界萃取收益率 +0.09x' },
      ],
    },
    deathBroadcast: '【天道实况】域外客「{name}」美滋滋当着第一仙宗大真传，岂料破境元婴那夜护山大阵血纹暴亮，活活抽干了他一身道基祭了血炉！残碑血字惊心：「第一大宗是吃人血炉！快逃！」——押金四成五已入界心！',
    counterHighlight: '你掀开大殿金砖下的暗血铭文，冷笑一声反刻夺阵血印！前期被暗抽的虚弱瞬间一扫而空，反将整座仙宗血炉收为己用，往后开打自带血傀护盾与爆发战力！',
  },

  tan_lan_mi_wu: {
    sectName: '聚宝迷雾楼',
    sectRank: '古宝荒冢主宰',
    sectTrait: '故意在荒原古冢撒下漫山发光异宝，每一件都缠着看不见的贪雾丝线，拿得越多、老祖杀你越像砍瓜切菜。',
    guardian: {
      name: '噬贪楼主 · 金万钧',
      title: '噬贪楼主',
      sectName: '聚宝迷雾楼',
      sanctuaryName: '万宝千欲阁',
      law: 'star',
      styleId: 'chaos_origin',
      treasureName: '九欲聚宝幡',
      backstory: '原是富可敌国的界海巨商，悟出“人心贪念比仙剑更利”，专设满地无主宝光当鱼饵，专钓管不住手的外来摸宝客。',
      quote: '「哈哈哈哈！看看你乾坤袋里塞得鼓鼓囊囊的宝贝——全都是老夫亲手埋的养威饵，今日拿你的命连本带利收回！」',
      defeatQuote: '「竟然当着老夫的面把满袋重宝震成飞灰反破我的迷雾……好狠的心性！」',
    },
    chronicleBeats: [
      '【第 {y1} 仙年 · 万冢宝光】五域废墟一夜之间冒出数千座无主古冢，宝光冲霄，引得无数修士红着眼拼死抢夺。',
      '【第 {y2} 仙年 · 聚宝楼收网】巨商【金万钧】催动「九欲聚宝幡」，所有怀揣古宝者皆被贪雾反噬，沦为楼主祭品。',
      '【第 {y3} 仙年 · 迷雾蔽天】噬贪楼主高踞万宝千欲阁，静候贪得无厌的域外寻宝人把自己的威压喂到无敌。',
    ],
    prodigyChoice: {
      title: '天道抉择 · 穷书生拒捡路边仙宝',
      prompt: '过路穷书生【苏清贫】在荒冢前识破宝光迷心，立碑告诫世人“天上掉宝必有血债”：',
      options: [
        { id: 'smite_prodigy', name: '迷雾吞心，毁碑灭人', desc: '贪雾淹没书生，噬贪楼主威压大涨，护界老祖战力 +9%' },
        { id: 'corrupt_hound', name: '诱其堕落成黑市托儿', desc: '收为眼线专哄外客拿假宝，巡界暗险加剧且初始权柄 +0.5' },
        { id: 'allow_preach', name: '任其留名，灵气归正', desc: '天地宝气沉淀更厚重，本界萃取收益率 +0.09x' },
      ],
    },
    deathBroadcast: '【天道实况】域外摸宝客「{name}」一路见宝必抢，怀里塞满诱饵古宝闯入圣地，岂料老祖借他一身贪雾威压暴涨数倍，三招劈死当场！残碑泣血：「路边发光的无主重宝全是有毒鱼饵！」——押金四成五归界心！',
    counterHighlight: '你看穿宝光深处勾魂夺魄的细密贪雾，不但死死克制住贪心，更当场震碎一枚诱饵古宝反震雾源——这下护界老祖和界心化身的攻防反倒要被你狠狠削去一截！',
  },

  yin_guo_xue_shui: {
    sectName: '红线刑天司',
    sectRank: '天罚执法机构',
    sectTrait: '将全界城池凡人与土著散修以无形因果红线相连，外客每杀一名土著，便等于亲手给造物主递刀、给自己叠死刑。',
    guardian: {
      name: '血税判官 · 钟离煞',
      title: '血税判官',
      sectName: '红线刑天司',
      sanctuaryName: '赤线镇魂台',
      law: 'thunder',
      styleId: 'thunder_ctrl',
      treasureName: '业血生死簿',
      backstory: '本是镇守边城的老将，见域外恶客动辄屠城夺宝，怒而以全城忠魂立下血税契约：凡杀我界一人者，天雷必追杀到死！',
      quote: '「你身上缠着好浓的血线啊，域外屠夫！老夫生死簿上记着你杀的每一个本界人，今天拿雷劫一笔笔讨回来！」',
      defeatQuote: '「你一路未杀我界一名无辜，反倒跟我界年轻才俊结下善缘……罢，这红线锁不住你，过去吧！」',
    },
    chronicleBeats: [
      '【第 {y1} 仙年 · 红线牵城】边城遭劫后怨魂不散，整座天地的城郭山村之间竟浮现万千无形因果红线。',
      '【第 {y2} 仙年 · 刑天司立契】老将【钟离煞】执掌「业血生死簿」，立下铁血律条：滥杀土著者血债缠身，天道权柄自生！',
      '【第 {y3} 仙年 · 丧鼓悬云】赤线镇魂台高耸入云，谁敢把本界土著当草芥屠戮，必招天雷与众怒加身。',
    ],
    prodigyChoice: {
      title: '天道抉择 · 土著侠女与外客结盟',
      prompt: '青霜城侠女【柳如霜】不忍见两界互屠，竟公开与落难域外客论道交友，隐隐有瓦解血税之势：',
      options: [
        { id: 'smite_prodigy', name: '以叛界论罪，严刑镇压', desc: '红线刑天司杀鸡儆猴，血税判官威势暴涨，护界老祖战力 +9%' },
        { id: 'corrupt_hound', name: '假意招安，反设美人局', desc: '借其名号钓鱼截杀外客，巡界暗险加剧且初始权柄 +0.5' },
        { id: 'allow_preach', name: '默许论道，百花齐放', desc: '天地文运与灵脉并旺，本界萃取收益率 +0.09x' },
      ],
    },
    deathBroadcast: '【天道实况】域外恶客「{name}」沿途顺手屠灭土著世家夺宝，浑不知头顶血债红线早已叠成乌云！造物主借他充能的天道权柄一道紫雷劈落，当场烧成焦炭！碑上遗言：「别乱杀土著！杀一个叠一层死罪！」——押金四成五归界心！',
    counterHighlight: '你瞥见村镇上空若隐若现的因果红线，立刻按住剑柄止杀论道！不仅分文权柄没送给造物主，还顺势折服了本界几位年轻奇才，愿随你并肩杀上圣地讨伐老魔！',
  },
};

// =========================================================================
// 2. 常规护界老祖池（当暗法则不足 3 条时补足活生生的本土大人物）
// =========================================================================
const NORMAL_GUARDIAN_POOL = [
  {
    name: '镇天国师 · 萧九玄',
    title: '镇天国师',
    sectName: '太玄圣朝',
    sanctuaryName: '紫微封天殿',
    law: 'array',
    styleId: 'iron_array',
    treasureName: '山河镇国玉玺',
    backstory: '辅佐太玄圣朝三代帝王的铁血国师，以九州气运布下混元护国大阵，平生最恨域外宵小觊觎江山。',
    quote: '「普天之下莫非王土！域外野修未递拜帖便敢擅闯紫微殿，先吃本国师一记山河镇压！」',
    defeatQuote: '「九州大阵竟被你生生撕开……好，且去见见天宫那位吧，看看你能不能活着走出去！」',
  },
  {
    name: '赤练魔君 · 厉千绝',
    title: '赤练魔君',
    sectName: '幽冥血河宗',
    sanctuaryName: '血河白骨坛',
    law: 'blood',
    styleId: 'blood_frenzy',
    treasureName: '噬魂赤练枪',
    backstory: '从北荒死囚营杀出来的盖世魔头，凭一杆血枪生生打下半壁江山，被天道册封为护界煞星。',
    quote: '「哈哈哈，又来一个细皮嫩肉的域外肥羊！正好拿你的元神给老子擦擦枪！」',
    defeatQuote: '「痛快！几千年没打过这么硬的骨头了，老子的赤练枪送你又何妨！」',
  },
  {
    name: '紫袍雷尊 · 雷万钧',
    title: '紫袍雷尊',
    sectName: '九霄神雷府',
    sanctuaryName: '天罚落雷坪',
    law: 'thunder',
    styleId: 'thunder_ctrl',
    treasureName: '紫电雷鸣鼓',
    backstory: '坐守天柱峰八千年的雷道宿老，脾气火爆如雷，凡外域生灵踏入雷坪三里必遭九重神雷轰顶。',
    quote: '「站住！管你是哪方天界的过江龙，过了我落雷坪这三道天雷再说话！」',
    defeatQuote: '「好硬的身板！连挨老夫三记紫霄雷还能站着，算你小子有点真本事！」',
  },
  {
    name: '归墟散人 · 云无涯',
    title: '归墟散人',
    sectName: '鸿蒙观星台',
    sanctuaryName: '混沌归墟崖',
    law: 'chaos',
    styleId: 'chaos_origin',
    treasureName: '太初混沌拂尘',
    backstory: '不问世事的观星老道，却早从星象算出此界终将迎客破灭，决意守在崖前替苍生挡一挡域外劫数。',
    quote: '「道友远道而来，何苦毁我一界生灵？若执意夺界心，便先过了贫道这一关。」',
    defeatQuote: '「天数如此，终究挡不住么……道友既胜，还望对界内凡俗留一线生机。」',
  },
  {
    name: '寒霜剑婆 · 梅疏影',
    title: '寒霜剑婆',
    sectName: '雪岭孤剑斋',
    sanctuaryName: '千丈冰剑窟',
    law: 'sword',
    styleId: 'sword_rush',
    treasureName: '九寒霜华剑',
    backstory: '三千年前曾被一名域外负心剑客骗走镇斋仙经，从此白发守窟，见了域外修士便剑剑往死里递。',
    quote: '「你们这群天外来的东西，嘴里没一句真话！今日便叫你尝尝我冰剑窟三千年的怨剑！」',
    defeatQuote: '「你的剑意倒是堂堂正正，不像当年那厮阴险……罢了，冰窟宝库你自己拿去。」',
  },
];

// =========================================================================
// 3. 15 片特色疆域地貌库（每界生成 5 大特色疆域）
// =========================================================================
export const REGION_POOL = [
  { id: 'r_pill_valley', name: '焦药枯骨谷', terrain: '紫雾弥漫的残破药山', ecology: '满谷灵草叶背泛黑，风里飘着焦苦药腥与旧丹炉碎响。', specialty: '赤纹灵芝与古丹渣', dangerHint: '坊市游医笑里藏刀，切莫轻信免费赠丹。', lawAffinity: 'ni_dan_du' },
  { id: 'r_sword_ridge', name: '断剑悲鸣岭', terrain: '插满十万残剑的赤铁荒崖', ecology: '高崖罡风穿过剑孔如鬼哭狼嚎，铁锈随雨滴落成赤溪。', specialty: '玄铁剑髓与古剑碑拓片', dangerHint: '莫在崖顶轻易亮剑炫锋，天上剑意专砍出头鸟。', lawAffinity: 'ni_feng_jie' },
  { id: 'r_tide_gorge', name: '绝灵大裂谷', terrain: '灵气忽涨忽枯的深邃峡谷', ecology: '谷底怪石生满潮痕，灵雾退潮时连火把都会骤然熄灭。', specialty: '定潮灵晶与深谷寒髓', dangerHint: '赶路务必算清灵潮起落，免得半道气海被抽干。', lawAffinity: 'jue_ling_chao' },
  { id: 'r_white_village', name: '朝暮白发原', terrain: '青草半日枯黄的诡异原野', ecology: '官道客栈的掌柜与牧童尽皆鹤发童颜，日影走得快得吓人。', specialty: '枯荣灵木与岁纹玉', dangerHint: '此地打坐快得反常，小心一觉醒来白发苍苍。', lawAffinity: 'zhe_shou_dao' },
  { id: 'r_reverse_falls', name: '逆流悬瀑泽', terrain: '大河倒挂上天的大泽', ecology: '瀑布自谷底倒冲入云，水鸟倒着飞，雷声总比闪电早半拍。', specialty: '逆流玄水与倒影灵珠', dangerHint: '遇敌切莫仗着身法抢头招，免得打在棉花上。', lawAffinity: 'dao_guo_lv' },
  { id: 'r_gold_peak', name: '金阙香火峰', terrain: '金碧辉煌的万丈仙山', ecology: '白玉石阶终日香烟袅袅，外门弟子笑脸相迎，唯独地底隐传铁链声。', specialty: '紫金香灰与真传灵玉', dangerHint: '越是白送的重礼，背后要收的价越吓人。', lawAffinity: 'wei_dao_zong' },
  { id: 'r_greed_ruins', name: '千冢流霞墟', terrain: '遍地宝光冲天的上古荒冢', ecology: '残垣断壁间漂浮着五颜六色的无主法宝，看久了心跳加速眼发红。', specialty: '流霞古玉与无主灵器', dangerHint: '满地发光的宝贝没人捡，你猜先来的那些人去哪了？', lawAffinity: 'tan_lan_mi_wu' },
  { id: 'r_redline_city', name: '青霜红线城', terrain: '烟火鼎盛的凡修混居古城', ecology: '城楼屋檐下飘着极细的赤红丝线，每逢街角起杀机便传闷鼓声。', specialty: '古城秘闻与坊市奇珍', dangerHint: '城中土著看似弱小，动了杀手小心头顶招雷。', lawAffinity: 'yin_guo_xue_shui' },
  { id: 'r_star_desert', name: '坠星赤漠', terrain: '陨铁遍地的暗红戈壁', ecology: '夜里天星低垂仿佛触手可及，沙丘下埋着上个纪元崩碎的古阵残骸。', specialty: '星陨寒铁与赤漠灵砂', dangerHint: '荒漠里常有巡界老怪乘星光暗中窥视。', lawAffinity: null },
  { id: 'r_blood_marsh', name: '幽冥血沼', terrain: '气泡翻涌的赤红古泽', ecology: '枯树盘根错节，白骨铺成栈道，偶有残魂抱着旧玉简在雾里游荡。', specialty: '血纹灵莲与前人遗骸', dangerHint: '雾浓难辨真假路径，极易撞进伪装圣地。', lawAffinity: null },
  { id: 'r_cloud_sea', name: '扶桑云海渡', terrain: '万丈悬空仙岛群', ecology: '仙鹤衔书飞过铁索桥，岛间黑市夜夜开张，专做域外客的情报买卖。', specialty: '云母仙露与黑市密卷', dangerHint: '黑市鱼龙混杂，真消息值千金，假消息要人命。', lawAffinity: null },
  { id: 'r_ice_abyss', name: '北冥寒剑渊', terrain: '终年飘雪的万仞冰峡', ecology: '冰壁里冻着数百具保持拔剑姿势的古尸，寒气能冻住寻常法力。', specialty: '太阴冰髓与古尸残宝', dangerHint: '冰渊深处常藏着不世出的隐世剑修。', lawAffinity: null },
  { id: 'r_central_city', name: '中州天穹城', terrain: '耸入云端的王道巨城', ecology: '茶楼说书人日夜议论三大圣地恩怨，城门界碑上刻满前人血字。', specialty: '圣朝贡茶与天下风闻', dangerHint: '打听三大老祖底细与假圣地流言的绝佳去处。', lawAffinity: null },
  { id: 'r_thunder_peak', name: '紫霄落雷崖', terrain: '雷云终年不散的黑石绝壁', ecology: '闪电如银蛇在石柱间乱窜，崖底长满借雷火淬炼出的灵药。', specialty: '雷击木与紫电晶', dangerHint: '造物主若想降雷劫，此地雷威格外凶猛。', lawAffinity: null },
  { id: 'r_ancient_temple', name: '残灯旧道原', terrain: '荒草没膝的破败古观群', ecology: '香火早已断绝，唯有几个扫地枯灯老道守着斑驳石碑不肯离去。', specialty: '太古残碑拓本与秘法心得', dangerHint: '这里穷得叮当响，却是整个世界最藏真话的地方。', lawAffinity: null },
];

const SECT_MID_POOL = ['青云灵谷', '百草清虚盟', '星枢书院', '沧溟阵府', '南岳玄机阁'];
const SECT_OLD_POOL = ['残灯旧道脉', '寒山断碑庐', '枯井散修盟', '荒原守墓脉'];

// =========================================================================
// 4. 创世活世界生成器 & 封门发育逐段演化器
// =========================================================================
export function generateLivingWorldContent(world, rng) {
  const years = world.evolvedYears;
  const sealYears = Math.round(years * 0.85);
  const darkLaws = world.darkLaws || [];

  // ① 精选 5 片特色疆域（优先纳入本界暗法则对应的特色地貌！）
  const pickedRegions = [];
  const usedIds = [];
  for (const lawId of darkLaws) {
    const match = REGION_POOL.find((r) => r.lawAffinity === lawId && !usedIds.includes(r.id));
    if (match && pickedRegions.length < 5) {
      pickedRegions.push({ ...match, idx: pickedRegions.length, guardianIdx: -1 });
      usedIds.push(match.id);
    }
  }
  const restPool = REGION_POOL.filter((r) => !usedIds.includes(r.id));
  while (pickedRegions.length < 5 && restPool.length > 0) {
    const idx = Math.floor(rng() * restPool.length) % restPool.length;
    const r = restPool.splice(idx, 1)[0];
    pickedRegions.push({ ...r, idx: pickedRegions.length, guardianIdx: -1 });
  }

  // ② 生成 3 位有名有姓、有身世、有真实成长轨迹的本土护界老祖
  const guardianTemplates = [];
  for (const lawId of darkLaws) {
    if (guardianTemplates.length < 3 && DARK_LAW_LORE[lawId]?.guardian) {
      guardianTemplates.push({ ...DARK_LAW_LORE[lawId].guardian, sourceDarkLaw: lawId });
    }
  }
  const normalCopy = [...NORMAL_GUARDIAN_POOL];
  while (guardianTemplates.length < 3 && normalCopy.length > 0) {
    const idx = Math.floor(rng() * normalCopy.length) % normalCopy.length;
    guardianTemplates.push({ ...normalCopy.splice(idx, 1)[0], sourceDarkLaw: null });
  }

  const growthSteps = world.guardianGrowthSteps || ['金丹圆满', '元婴初期', '元婴中期', '元婴后期', '化神初期', '化神后期'];
  const guardians = guardianTemplates.map((tpl, idx) => {
    const reg = pickedRegions[idx] || pickedRegions[0];
    reg.guardianIdx = idx;
    // 3 位老祖强度错落有致（0.91x / 0.96x / 1.01x）且随封门发育时长与投入倍率逐步长成！
    const finalPowerBase = Number((world.creatorPower * (0.91 + idx * 0.048)).toFixed(3));
    const startPowerBase = Number((finalPowerBase * 0.72).toFixed(3));
    const targetRealmIdx = Math.min(growthSteps.length - 1, Math.max(2, growthSteps.length - 3 + idx));
    const startRealm = growthSteps[0];
    const targetRealm = growthSteps[targetRealmIdx];
    const st = styleForLaw(tpl.law);
    return {
      idx,
      id: `guardian_${idx}`,
      name: tpl.name,
      title: tpl.title,
      sectName: tpl.sectName,
      sanctuaryName: tpl.sanctuaryName,
      regionIdx: reg.idx,
      regionName: reg.name,
      law: tpl.law,
      styleId: tpl.styleId || st.id,
      treasureName: tpl.treasureName,
      backstory: tpl.backstory,
      quote: tpl.quote,
      defeatQuote: tpl.defeatQuote,
      sourceDarkLaw: tpl.sourceDarkLaw,
      realmLabel: startRealm,
      startRealmLabel: startRealm,
      targetRealmLabel: targetRealm,
      growthPct: 10,
      growthHistory: [
        `【太初开蒙】${tpl.name}于「${reg.name}」初立「${tpl.sectName}」，修为尚在【${startRealm}】。`,
      ],
      startPowerBase,
      powerBase: startPowerBase,
      finalPowerBase,
      defeated: false,
      defeatedBy: null,
      empowerStacks: 0,
      isFakeSanctuary: idx === world.fakeSanctuaryIdx,
      ambushTriggered: false,
      slots: [...st.defaultSlots],
      form: st.internalForm,
      tactics: st.internalTactics.map((t) => ({ ...t })),
      feintSlot: st.defaultFeintSlot,
      feintTell: st.defaultFeintTell,
    };
  });

  // ③ 三大宗门（第一仙宗直接挂钩暗法则畸变宗门或第一位老祖大宗！）
  const hasFakeSect = darkLaws.includes('wei_dao_zong');
  const topSectName = hasFakeSect
    ? DARK_LAW_LORE.wei_dao_zong.sectName
    : (guardians[0]?.sectName || '太玄正道宗');
  const sects = [
    {
      idx: 0,
      name: topSectName,
      rank: '本界第一仙宗',
      isFakeBloodAltar: hasFakeSect,
      xpBonus: hasFakeSect ? 1.55 : 1.32,
      desc: hasFakeSect
        ? '琉璃金顶、香火最盛，对新拜入的天骄百般厚赐，门人却讳莫如深。'
        : `由「${guardians[0].title}」一手扶植，灵脉最肥、规矩森严。`,
    },
    {
      idx: 1,
      name: pick(SECT_MID_POOL, rng),
      rank: '中流正道名门',
      isFakeBloodAltar: false,
      xpBonus: 1.15,
      desc: '底蕴平正，不争虚名，门中藏有不少关于五域风物的古籍。',
    },
    {
      idx: 2,
      name: pick(SECT_OLD_POOL, rng),
      rank: '破败旧道遗脉',
      isFakeBloodAltar: false,
      xpBonus: 0.98,
      desc: '山门冷清破败，却藏着本界最古老的残碑真话与暗律秘闻。',
    },
  ];

  // ④ 初始《创世纪年录》（随着封门发育小时数推进，还会持续长出 8~12 条鲜活纪年！）
  const chronicle = [
    {
      hour: 0,
      year: 1,
      tag: '太初辟界',
      text: `【太初元年】造物主开辟「${world.name}」，演化出「${pickedRegions.map((r) => r.name).join('、')}」五域山河，定下封门养界 ${world.sealHours} 小时。`,
    },
    {
      hour: 0,
      year: Math.round(sealYears * 0.08),
      tag: '生灵开智',
      text: `【第 ${Math.round(sealYears * 0.08).toLocaleString()} 仙年】五域灵脉初通，${guardians[0].name}、${guardians[1].name}与${guardians[2].name}尚为一方新秀，各自在圣地开宗立派。`,
    },
  ];

  // ⑤ 动态生成 3 次点名本界真实人物/老祖的《天道抉择》！
  const firstLawLore = darkLaws[0] ? DARK_LAW_LORE[darkLaws[0]] : null;
  const choice0 = firstLawLore
    ? { idx: 0, ...firstLawLore.prodigyChoice }
    : {
        idx: 0,
        title: `天道抉择 · ${pickedRegions[0].name}奇才悟道`,
        prompt: `${pickedRegions[0].name}寒门散修【林墨】在废墟里悟出破阵绝学，恐日后被域外客借走，你将如何落子？`,
        options: [
          { id: 'smite_prodigy', name: '天火灭口，收其绝学', desc: `绝学归入圣地，${guardians[0].title}等三位老祖护界战力 +9%` },
          { id: 'corrupt_hound', name: '点化林墨为巡山鹰犬', desc: '界内巡界暗险加剧，且初始天道权柄 +0.5' },
          { id: 'allow_preach', name: '放任传道，反哺灵脉', desc: '五域香火暴涨，本界萃取收益率 +0.09x' },
        ],
      };

  const choice1 = {
    idx: 1,
    title: `天道抉择 · ${guardians[0].sectName}与${guardians[1].sectName}血战夺脉`,
    prompt: `封门中叶，${guardians[0].name}与${guardians[1].name}为争夺「${pickedRegions[2].name}」主灵脉大打出手，苍生涂炭：`,
    options: [
      { id: 'gain_authority', name: '降下天道敕令调停', desc: '收束二宗敬畏，初始天道权柄 +1 点（关键时刻多一次杀招）' },
      { id: 'miasma_zone', name: '纵容血战，瘴气蔽日', desc: '五域迷雾加重，域外客探查暗法则难度大增' },
      { id: 'accelerate_era', name: '催化纪元劫气', desc: '若守界成功，最终结算纪元业力 +20%' },
    ],
  };

  const fakeG = guardians[world.fakeSanctuaryIdx] || guardians[1];
  const choice2 = {
    idx: 2,
    title: `天道抉择 · 界门将启，敕封镇界铁律`,
    prompt: `界门洞开前夜，三大圣地已成气候，「${fakeG.sanctuaryName}」已暗布假圣地死局，最后一道天意落在何处？`,
    options: [
      { id: 'fake_bait', name: `重装「${sects[0].name}」诱饵`, desc: '第一仙宗甜头更香，诱惑更多外来劫主一头扎进圈套' },
      { id: 'iron_wall', name: '铁壁敕封界心化身', desc: '造物主守界化身基础攻防 +8%，界心更难被破' },
      { id: 'decoy_core', name: `加固「${fakeG.sanctuaryName}」死局埋伏`, desc: '不打听虚实就莽上门的外客，进门先吃 22% 埋伏重创！' },
    ],
  };

  const omens = darkLaws.map((id) => DARK_LAW_BY_ID[id].omen);
  if (omens.length === 0) omens.push('五域灵气澄澈如镜，三大圣地香火鼎盛，看不出明显诡异天象。');

  world.regions = pickedRegions;
  world.sects = sects;
  world.guardians = guardians;
  world.genesisChoices = [choice0, choice1, choice2];
  world.chronicle = chronicle;
  world.omens = omens;
  world.sealedEvolutionStage = 0; // 0 -> 1 -> 2 -> 3（随封门进度逐步演进）
}

/**
 * 封门发育逐段演化：每推进 1~2 小时真实看到 3 位本土护界老祖一步步破境、吞并宗门、因暗法则畸变证道！
 */
export function evolveSealedWorld(world, prevHour, nextHour) {
  const sealH = Math.max(1, world.sealHours);
  const clampedH = Math.min(sealH, nextHour);
  const progress = Math.min(1, clampedH / sealH);
  const sealYears = Math.round(world.evolvedYears * 0.85);
  const growthSteps = world.guardianGrowthSteps || ['金丹圆满', '元婴初期', '元婴中期', '元婴后期', '化神初期', '化神后期'];

  // 更新当前演进仙年与老祖实时成长进度
  world.currentYear = Math.max(world.currentYear, Math.round(sealYears * Math.max(0.10, progress)));

  const newStage = progress >= 0.99 ? 3 : progress >= 0.66 ? 2 : progress >= 0.33 ? 1 : 0;
  const oldStage = world.sealedEvolutionStage || 0;

  // 实时更新 3 位护界老祖战力与当前境界
  for (const g of world.guardians) {
    g.growthPct = Math.round(10 + 90 * progress);
    g.powerBase = Number((g.startPowerBase + (g.finalPowerBase - g.startPowerBase) * progress).toFixed(3));
    const targetIdx = growthSteps.indexOf(g.targetRealmLabel);
    const maxIdx = targetIdx >= 0 ? targetIdx : growthSteps.length - 1;
    const curIdx = Math.min(maxIdx, Math.floor(maxIdx * progress + 0.001));
    g.realmLabel = growthSteps[curIdx];
  }

  // 每跨越 1/3 封门发育里程碑，写入鲜活的《创世纪年录》与老祖成长履历！
  const milestones = [
    { stage: 1, pct: 0.34, label: '封门初成' },
    { stage: 2, pct: 0.68, label: '中叶争雄' },
    { stage: 3, pct: 0.98, label: '老祖大成' },
  ];

  for (const ms of milestones) {
    if (newStage >= ms.stage && oldStage < ms.stage) {
      const yNow = Math.round(sealYears * ms.pct);
      const hr = Number((sealH * ms.pct).toFixed(1));
      const lawId = world.darkLaws[(ms.stage - 1) % Math.max(1, world.darkLaws.length)];
      const lore = lawId ? DARK_LAW_LORE[lawId] : null;

      if (lore && lore.chronicleBeats[ms.stage - 1]) {
        const beat = lore.chronicleBeats[ms.stage - 1]
          .replace('{y1}', Math.round(sealYears * 0.28).toLocaleString())
          .replace('{y2}', Math.round(sealYears * 0.62).toLocaleString())
          .replace('{y3}', Math.round(sealYears * 0.92).toLocaleString());
        world.chronicle.push({ hour: hr, year: yNow, tag: '暗律异变', text: beat });
      }

      // 3 位护界老祖各自的真实成长事件
      for (const g of world.guardians) {
        if (ms.stage === 1) {
          g.growthHistory.push(`【封门 ${hr}h · 破境立威】${g.name}在「${g.regionName}」吞并三家附庸小宗，境界突破至【${g.realmLabel}】，炼就镇山重宝「${g.treasureName}」。`);
        } else if (ms.stage === 2) {
          const twist = g.sourceDarkLaw ? `借「${DARK_LAW_BY_ID[g.sourceDarkLaw].name}」暗律畸变入道` : '闭死关扫平四方叛逆';
          g.growthHistory.push(`【封门 ${hr}h · 圣地定鼎】${g.name}${twist}，强破【${g.realmLabel}】，将「${g.sanctuaryName}」化作龙潭虎穴！`);
        } else if (ms.stage === 3) {
          g.realmLabel = g.targetRealmLabel;
          g.powerBase = g.finalPowerBase;
          g.growthPct = 100;
          g.growthHistory.push(`【封门圆满 · 护界老祖成】历经 ${sealYears.toLocaleString()} 仙年演化，${g.name}已臻【${g.realmLabel}】巅峰，坐镇「${g.sanctuaryName}」恭候域外强敌！`);
        }
      }

      if (ms.stage === 2) {
        world.chronicle.push({
          hour: hr,
          year: yNow,
          tag: '三宗鼎立',
          text: `【第 ${yNow.toLocaleString()} 仙年】「${world.guardians[0].sectName}」「${world.guardians[1].sectName}」「${world.guardians[2].sectName}」三分天下，各自老祖皆已渡过天劫称尊一方。`,
        });
      } else if (ms.stage === 3) {
        world.chronicle.push({
          hour: sealH,
          year: sealYears,
          tag: '界门将启',
          text: `【第 ${sealYears.toLocaleString()} 仙年】封门养界圆满！三位护界老祖尽数成型（${world.guardians.map((g) => `${g.title}·${g.realmLabel}`).join(' / ')}），世界步入最后 ${world.endgameYearsLeft.toLocaleString()} 仙年，界门洞开！`,
        });
      }
    }
  }

  world.sealedEvolutionStage = Math.max(oldStage, newStage);
}

// =========================================================================
// 5. 造物主「天道实况播报」生成器
// =========================================================================
export function formatDeathBroadcast(world, exp, reason, lawId = null) {
  if (lawId && DARK_LAW_LORE[lawId]?.deathBroadcast) {
    return DARK_LAW_LORE[lawId].deathBroadcast.replaceAll('{name}', exp.name);
  }
  return `【天道实况】域外客「${exp.name}」止步于${exp.stageName || '异界途中'}，${reason}！其随身押金四成五已化作灵流反哺界心，临死在界门残碑刻下怨恨血字！`;
}

export function formatGuardianKillBroadcast(world, exp, guardian, hitFakeAmbush = false) {
  if (hitFakeAmbush) {
    return `【天道实况 · 假圣地大胜！】域外客「${exp.name}」连虚实都不打听便莽撞闯入「${guardian.sanctuaryName}」，一脚踩中你亲手布下的假圣地死局！先被伏阵炸掉一截血，再遭${guardian.name}当场斩杀！押金四成五已反哺界心！`;
  }
  return `【天道实况 · 老祖扬威】${guardian.name}（${guardian.realmLabel}）坐镇「${guardian.sanctuaryName}」迎战域外客「${exp.name}」，激战数合将其斩于阵前！老祖冷笑收宝，押金四成五已反哺界心！`;
}

// =========================================================================
// 6. 48 张高质量古风修仙异界遭遇事件卡（绝不剧透暗法则！暗藏伏笔！）
// =========================================================================
/**
 * 每张事件卡结构：
 * - id, title, category ('dark_clue' | 'dark_hazard' | 'dark_counter' | 'act1_arrival' | 'act2_adventure' | 'act3_endgame')
 * - darkLaw: 关联暗法则 ID 或 null
 * - requiresKnown: boolean（破律反杀高光卡，需已识破该暗法则才出现！）
 * - actMin, actMax: 1~3
 * - narrative: 80~130 字极有画面感描写（支持 {world} / {region} / {sect0} / {sect1} / {sect2} / {g0} / {g1} / {g2} / {sanc0} / {sanc1} / {sanc2}）
 * - choices: 2~3 个风险收益鲜明的真实抉择按钮（带 tag 供机器人按性格盲推选择，玩家靠直觉与观察选！）
 */
export const WORLD_EVENT_DECK = [
  // =======================================================================
  // A. 8 条逆天暗法则专属 24 张卡（每条 3 张：微末异象试探 / 深渊险境 / 破律反杀高光）
  // =======================================================================

  // --- 1. 逆丹毒 (ni_dan_du) ---
  {
    id: 'evt_nidan_1', title: '药铺飘来焦苦腥', category: 'dark_clue', darkLaw: 'ni_dan_du', requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '行至{region}山脚坊市，整条长街十步一间丹阁，金匾写满“九转回春”。可你刚走近，一阵焦苦带铁锈味的药烟扑面而来；墙角几个灰衣散修宁可捂着流血的胸口硬熬，也不敢看柜台上的白玉药瓶一眼。',
    choices: [
      { id: 'sniff_ash', label: '掏灵石买一撮废丹渣细验药理', hint: '耗些许心神，探明药铺诡异真相', tag: 'investigate', effect: { discoverLaw: 'ni_dan_du', xp: 45 } },
      { id: 'swallow_sample', label: '趁老板招揽白嫖一枚“回春试吃丹”', hint: '似乎能白回一口血，但药味古怪', tag: 'greedy', effect: { triggerPillTrap: true, xp: 30 } },
      { id: 'chat_wounded', label: '递块干粮给墙角伤修打听行情', hint: '稳妥稳健，顺带结交本界散修', tag: 'mercy', effect: { clueBoost: 0.55, ally: 1, xp: 40 } },
    ],
  },
  {
    id: 'evt_nidan_2', title: '黑烟药炉轰然炸裂', category: 'dark_hazard', darkLaw: 'ni_dan_du', requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '{region}深处一座古丹殿忽然震响，紫黑色药雾翻涌而出，殿内传出凄厉惨叫——一名域外先行者满脸黑纹爬出石阶，怀里紧攥着半瓶极品疗伤灵丹，临死前死死指着药瓶嘶喊着什么。',
    choices: [
      { id: 'hold_breath', label: '屏息凝神，绕开药雾搜检他留下的笔记', hint: '谨慎识破异象，可获关键线索', tag: 'investigate', effect: { discoverLaw: 'ni_dan_du', xp: 55, lootMul: 0.16 } },
      { id: 'grab_pills', label: '趁乱冲进殿里把极品丹药全兜走并服一颗压惊', hint: '高收益高风险，可能中招', tag: 'bold', effect: { triggerPillTrap: true, lootMul: 0.28, xp: 45 } },
      { id: 'meditate_clear', label: '盘膝辟谷吐纳，用自身真气逼散周身毒烟', hint: '不碰丹药稳步复元并涨修为', tag: 'safe', effect: { hpDelta: 0.18, xp: 60 } },
    ],
  },
  {
    id: 'evt_nidan_3', title: '反炼枯骨逆心丹', category: 'dark_counter', darkLaw: 'ni_dan_du', requiresKnown: true, actMin: 2, actMax: 3,
    narrative: '既已看破此界“良药化剧毒”的诡谲天道，你在一处荒废丹房里翻出三枚上品补元丹，冷笑一声：既然护界老祖与我等一样呼吸这方天地灵气，若反炼成无味毒粉暗中投入敌阵……',
    choices: [
      { id: 'brew_counter', label: '以毒攻毒！亲手反炼绝命逆丹留作暗器', hint: '破律高光：下场老祖/界心开局直泻 20% 血！', tag: 'counter', effect: { breakLaw: 'ni_dan_du', xp: 95 } },
      { id: 'sell_secret', label: '记下丹理顺手采一囊赤纹灵芝先稳境界', hint: '稳步进境并获少许特产', tag: 'safe', effect: { xp: 75, lootMul: 0.20, hpDelta: 0.14 } },
    ],
  },

  // --- 2. 逆锋劫 (ni_feng_jie) ---
  {
    id: 'evt_nifeng_1', title: '石碑前无人敢拔剑', category: 'dark_clue', darkLaw: 'ni_feng_jie', requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '路过{region}古演武坪，台下围满持木棒与钝铁棍的土著武修。一名外乡剑客冷笑一声抢先拔出三尺青锋劈出重剑，剑未落，半空竟凭空震下一道无形金铁反浪，把那剑客虎口崩裂倒飞十丈！',
    choices: [
      { id: 'study_wave', label: '细察半空剑气倒卷轨迹，摸清反噬规矩', hint: '冷静旁观，直击隐藏法则', tag: 'investigate', effect: { discoverLaw: 'ni_feng_jie', xp: 50 } },
      { id: 'test_heavy', label: '不信邪，亲自拔兵刃抢出一记重手试探', hint: '硬碰硬验证，恐伤气血但涨战意', tag: 'bold', effect: { hpDelta: -0.18, discoverLaw: 'ni_feng_jie', xp: 65 } },
      { id: 'ask_wooden', label: '向台下使木棍的土著老者虚心讨教', hint: '安全打听并结交善缘', tag: 'mercy', effect: { clueBoost: 0.60, ally: 1, xp: 45 } },
    ],
  },
  {
    id: 'evt_nifeng_2', title: '葬锋风口遇狂徒挑衅', category: 'dark_hazard', darkLaw: 'ni_feng_jie', requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '行至{region}狭道，三名满身煞气的黑袍巡山剑奴拦路冷笑，故意门户大开露着胸口破绽，冲你勾手指挑衅：“域外来的软脚虾，敢不敢照老子心口狠狠劈出第一招？”天上锈剑虚影正嗡嗡作响。',
    choices: [
      { id: 'soft_guard', label: '先以柔和轻招试探卸力，绝不抢出杀招', hint: '沉住气看破圈套，顺势识破法则', tag: 'safe', effect: { discoverLaw: 'ni_feng_jie', xp: 65, lootMul: 0.16 } },
      { id: 'full_strike', label: '哪受得了这气？起手就是一记裂石重轰！', hint: '莽撞抢先手，极可能吃天道反震', tag: 'bold', effect: { triggerBladeTrap: true, xp: 55 } },
      { id: 'slip_away', label: '暗中绕道岩缝溜走，顺手摸走石壁玄铁', hint: '保全状态，稳赚一点特产', tag: 'stealth', effect: { lootMul: 0.22, xp: 40 } },
    ],
  },
  {
    id: 'evt_nifeng_3', title: '以柔卸锋悟出空破', category: 'dark_counter', darkLaw: 'ni_feng_jie', requiresKnown: true, actMin: 2, actMax: 3,
    narrative: '既知此界专斩抢先露锋者，你在绝壁锈剑阵前闭目凝神半个时辰，忽然把兵器收鞘——第一招故意轻描淡写卸掉天道逆锋印，待那反噬散尽的第二息，顺势把满天剑意借为己用！',
    choices: [
      { id: 'master_soft', label: '领悟「以柔卸锋」！改排招序借势空破', hint: '破律高光：免反噬且第二手起伤害 +18%！', tag: 'counter', effect: { breakLaw: 'ni_feng_jie', xp: 95 } },
      { id: 'harvest_iron', label: '趁锈剑安静撬下几块玄铁剑髓冲境', hint: '拿特产并稳步增修为', tag: 'safe', effect: { xp: 75, lootMul: 0.22 } },
    ],
  },

  // --- 3. 绝灵潮 (jue_ling_chao) ---
  {
    id: 'evt_jueling_1', title: '山间灵雾忽然倒吸', category: 'dark_clue', darkLaw: 'jue_ling_chao', requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '你在{region}古道歇脚，方才还浓郁得能拧出水的灵气，竟如潮水般刷地退进地缝！连腰间聚灵玉佩都瞬间暗淡，三息之后灵气又轰然涌回，身旁老樵夫淡定数着拍子：“一、二、三、退！”',
    choices: [
      { id: 'count_tide', label: '蹲在石碑旁记下整整三轮灵潮涨退间隔', hint: '精准推演出四息绝灵规律', tag: 'investigate', effect: { discoverLaw: 'jue_ling_chao', xp: 50 } },
      { id: 'absorb_rush', label: '趁灵潮涌回时拼命狂吸灵气冲关', hint: '大涨修为，但潮退反震伤身', tag: 'bold', effect: { xp: 90, hpDelta: -0.14 } },
      { id: 'buy_chart', label: '塞给老樵夫几块碎灵石求教避潮诀窍', hint: '稳妥获线索且无损气血', tag: 'safe', effect: { clueBoost: 0.65, xp: 45 } },
    ],
  },
  {
    id: 'evt_jueling_2', title: '枯灵裂谷困死局', category: 'dark_hazard', darkLaw: 'jue_ling_chao', requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '刚踏进{region}深谷采药，脚下青石骤然发干，整座山谷的灵气眨眼被抽成真空！你体表护盾咔嚓裂开细纹，谷顶两头饥饿的荒古妖兽正盯着你法力空虚的空当蓄势扑来。',
    choices: [
      { id: 'seal_dantian', label: '死守丹田气海不漏一丝，借地形周旋待潮回', hint: '冷静破局，直接识破绝灵潮', tag: 'safe', effect: { discoverLaw: 'jue_ling_chao', xp: 60 } },
      { id: 'burn_mana', label: '不管不顾硬催法力炸开岩壁强抢谷底灵晶！', hint: '捞一笔重宝，但气海震伤严重', tag: 'greedy', effect: { hpDelta: -0.22, lootMul: 0.30, xp: 45 } },
    ],
  },
  {
    id: 'evt_jueling_3', title: '留窍藏灵反吸地脉', category: 'dark_counter', darkLaw: 'jue_ling_chao', requiresKnown: true, actMin: 2, actMax: 3,
    narrative: '摸透每隔四息灵潮骤退的死穴后，你寻到一处地脉风眼盘坐试法：在灵潮倒卷那一刹，不抗不逃，反倒把十二窍穴张开如漏斗，生生把回流地底的磅礴灵流截进自家气海！',
    choices: [
      { id: 'learn_siphon', label: '练成「潮汐反吸」！变绝灵死劫为回蓝神技', hint: '破律高光：斗法潮退反回 180 法力且 +1 真气！', tag: 'counter', effect: { breakLaw: 'jue_ling_chao', xp: 95 } },
      { id: 'gather_crystal', label: '趁风眼大开挖一袋定潮灵晶留着带出界', hint: '稳拿厚利并涨修为', tag: 'safe', effect: { lootMul: 0.26, xp: 65 } },
    ],
  },

  // --- 4. 折寿道 (zhe_shou_dao) ---
  {
    id: 'evt_zheshou_1', title: '二十岁白发店小二', category: 'dark_clue', darkLaw: 'zhe_shou_dao', requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '在{region}山腰茶棚歇脚，端茶的店小二声音清脆分明还是个少年郎，抬头却满脸褶子、一头白雪似的枯发。他苦笑指着后山灵洞：“客官可别眼红那儿修炼快，我哥进去坐了三天，出来直接入土了。”',
    choices: [
      { id: 'inspect_pulse', label: '搭手把脉查探他体内异常流失的寿元', hint: '瞬间识破这方天地催命修炼的真相', tag: 'investigate', effect: { discoverLaw: 'zhe_shou_dao', xp: 45 } },
      { id: 'rush_cave', label: '修仙岂怕短命？钻进后山灵洞猛冲一波死关！', hint: '修为暴涨，但寿元恐遭恐怖折损', tag: 'bold', effect: { triggerLifeTrap: true, xp: 120 } },
      { id: 'give_tea_tip', label: '赏块灵玉谢他提点，细问附近可有延寿灵泉', hint: '稳妥涨线索，交好土著', tag: 'mercy', effect: { clueBoost: 0.65, ally: 1, xp: 40 } },
    ],
  },
  {
    id: 'evt_zheshou_2', title: '满洞白骨皆是速成客', category: 'dark_hazard', darkLaw: 'zhe_shou_dao', requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '你在{region}误入一座灵气浓得化雾的古修洞府，蒲团上竟整齐坐着七具金光闪闪的干枯骸骨——他们死前修为全冲到了极高境界，连脸上都还挂着破境狂喜的笑容，却被抽干最后一滴生机。',
    choices: [
      { id: 'read_bones', label: '退后三步细读洞壁刻痕，警示己身勿贪死关', hint: '识破折寿道并稳步参悟洞壁心法', tag: 'investigate', effect: { discoverLaw: 'zhe_shou_dao', xp: 65 } },
      { id: 'sit_mat', label: '借这逆天灵雾强坐半个时辰硬破瓶颈！', hint: '巨额修为，但寿元剧损风险极大', tag: 'bold', effect: { triggerLifeTrap: true, xp: 135 } },
      { id: 'take_relics', label: '朝七具前辈骸骨行礼，仅取走散落灵玉便退', hint: '稳赚特产，零风险', tag: 'safe', effect: { lootMul: 0.22, xp: 45 } },
    ],
  },
  {
    id: 'evt_zheshou_3', title: '古枯泉边燃寿换境', category: 'dark_counter', darkLaw: 'zhe_shou_dao', requiresKnown: true, actMin: 2, actMax: 3,
    narrative: '沿着老牧童指的荒沟，你竟真寻到一眼咕嘟冒着淡金气泡的古枯泉！泉水不仅能洗去折寿厄运，更映出一条狠辣捷径：若主动控火自燃十八年寿元，便可凭空换取惊人修为跃迁！',
    choices: [
      { id: 'burn_life_jump', label: '洗去折寿厄，果断自燃 18 年寿元强行破境！', hint: '破律高光：扣 18 寿元换 +210 修为且往后闭关免折寿！', tag: 'counter', effect: { breakLaw: 'zhe_shou_dao', xp: 60 } },
      { id: 'wash_only', label: '只饮泉水洗净衰气，不烧寿元求长稳', hint: '安全破除折寿厄，恢复少许生机', tag: 'safe', effect: { breakLawNoBurn: 'zhe_shou_dao', lifespanDelta: 10, xp: 75 } },
    ],
  },

  // --- 5. 倒果律 (dao_guo_lv) ---
  {
    id: 'evt_daoguo_1', title: '先听雷鸣后见电光', category: 'dark_clue', darkLaw: 'dao_guo_lv', requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '一场急雨扫过{region}，你骇然发觉天边先炸响震耳闷雷，隔了半息才亮起刺眼闪电；山涧溪水竟逆着石阶往山顶倒淌！河边两个小童互掷石子，先扔出去的软飘飘落地，后还手的却把大石砸得粉碎。',
    choices: [
      { id: 'deduce_reverse', label: '凝神推演因果倒流之象，顿悟先手吃亏奥秘', hint: '直接识破倒果律', tag: 'investigate', effect: { discoverLaw: 'dao_guo_lv', xp: 55 } },
      { id: 'collect_water', label: '先装两葫芦逆流玄水当特产，顾不上想太多', hint: '拿一笔特产并涨少许修为', tag: 'greedy', effect: { lootMul: 0.24, xp: 40 } },
      { id: 'watch_duel', label: '花几钱灵石请桥头老卒演示一趟后手掌法', hint: '稳步攒线索并涨战技修为', tag: 'safe', effect: { clueBoost: 0.65, xp: 55 } },
    ],
  },
  {
    id: 'evt_daoguo_2', title: '悬瀑古桥遇快剑伏击', category: 'dark_hazard', darkLaw: 'dao_guo_lv', requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '过{region}独木石桥时，桥头忽然掠出一名身披蓑衣的本土高手，长刀却迟迟按在鞘里不动，反而咧嘴笑道：“道友请先出招！谁先动，谁占大便宜呢！”瀑布水雾正倒卷着往天上飞。',
    choices: [
      { id: 'wait_second', label: '冷笑不接茬，死守门户逼他先递第一刀！', hint: '沉住气后发制人，直接识破倒果律', tag: 'safe', effect: { discoverLaw: 'dao_guo_lv', xp: 70, lootMul: 0.16 } },
      { id: 'strike_first', label: '先下手为强！抢出一记杀招直劈他面门', hint: '落入后手圈套，反遭重创', tag: 'bold', effect: { hpDelta: -0.22, discoverLaw: 'dao_guo_lv', xp: 50 } },
    ],
  },
  {
    id: 'evt_daoguo_3', title: '借果反倾改排守反阵', category: 'dark_counter', darkLaw: 'dao_guo_lv', requiresKnown: true, actMin: 2, actMax: 3,
    narrative: '既已明悟此界“先动折半、后发暴涨”的荒唐铁律，你在逆流瀑布下反复拆解自家四招顺序，故意卖个稳守架势引护界老祖抢攻，再反手将倒果天威灌进后手反击！',
    choices: [
      { id: 'invert_combo', label: '重排守反招序！借倒果律把后手威力拉到极限', hint: '破律高光：斗法后手威力飙升至 152%！', tag: 'counter', effect: { breakLaw: 'dao_guo_lv', xp: 95 } },
      { id: 'meditate_falls', label: '借逆流灵气洗炼经脉，稳步冲刺境界', hint: '大涨修为并回复血气', tag: 'safe', effect: { xp: 85, hpDelta: 0.14 } },
    ],
  },

  // --- 6. 伪道宗门 (wei_dao_zong) ---
  {
    id: 'evt_weidao_1', title: '香炉灰里的域外碎玉', category: 'dark_clue', darkLaw: 'wei_dao_zong', requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '{sect0}正在{region}大摆收徒仙宴，仙鹤起舞、灵果管够，连入门弟子都发上品灵玉。可你路过大殿后院倒灰处时，脚尖却踢到半块焦黑的域外身份玉牌——上面还刻着三个月前刚进此界的一位天骄名号！',
    choices: [
      { id: 'check_jade', label: '不动声色收起碎玉，暗中顺着血香摸向大阵地基', hint: '揪出第一仙宗惊天黑幕！', tag: 'investigate', effect: { discoverLaw: 'wei_dao_zong', xp: 55 } },
      { id: 'join_top_sect', label: '管他死活，先把第一仙宗丰厚的真传供奉拿了再说！', hint: '前期修为暴涨极爽，但恐埋下大祸', tag: 'greedy', effect: { joinSect: 0, xp: 85 } },
      { id: 'turn_old_sect', label: '心底发凉，转身去寻破败的「{sect2}」避风头', hint: '稳妥入旧道脉，更容易摸清本界真相', tag: 'safe', effect: { joinSect: 2, clueBoost: 0.55, xp: 50 } },
    ],
  },
  {
    id: 'evt_weidao_2', title: '真传洞府地底泛血纹', category: 'dark_hazard', darkLaw: 'wei_dao_zong', requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '夜半三更，{sect0}赐下的洞府白玉地板忽然渗出丝丝血气，墙角聚灵阵竟暗暗倒转，像无数只冰冷吸管往你丹田里钻！门外传功长老还在笑吟吟敲门：“爱徒可是快突破了？为师来替你护法呀。”',
    choices: [
      { id: 'break_array', label: '一脚踹碎聚灵阵眼，破窗逃出仙山！', hint: '当场识破伪道血炉，及时止损', tag: 'safe', effect: { discoverLaw: 'wei_dao_zong', leaveTopSect: true, xp: 60 } },
      { id: 'trust_master', label: '以为是破境异象，开门请长老进来“护法”', hint: '大意中计，道基与气血遭血炉狠抽！', tag: 'greedy', effect: { triggerBloodAltarTrap: true, xp: 40 } },
    ],
  },
  {
    id: 'evt_weidao_3', title: '反夺血炉炼血傀护身', category: 'dark_counter', darkLaw: 'wei_dao_zong', requiresKnown: true, actMin: 2, actMax: 3,
    narrative: '趁夜潜回{sect0}后山血炉总枢，你看着那座本打算拿你炼丹的万魂大阵，嘴角勾起冷笑：老魔头辛苦攒了千年的血气，既然已摸透阵眼符纹，何不反手抢过来给自己当护身血傀？！',
    choices: [
      { id: 'seize_furnace', label: '反夺血炉！清零虚弱并收血傀护盾与 +15% 战力', hint: '破律高光：全额回正战力且开战自带 14% 血傀护盾！', tag: 'counter', effect: { breakLaw: 'wei_dao_zong', xp: 95 } },
      { id: 'burn_furnace', label: '一把火烧毁血炉放走被困散修，换取土著死忠', hint: '结交 2 位土著盟友助阵并涨修为', tag: 'mercy', effect: { breakLaw: 'wei_dao_zong', ally: 2, xp: 70 } },
    ],
  },

  // --- 7. 贪婪迷雾 (tan_lan_mi_wu) ---
  {
    id: 'evt_tanlan_1', title: '荒冢满地无主宝光', category: 'dark_clue', darkLaw: 'tan_lan_mi_wu', requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '{region}一片乱葬古冢里竟密密麻麻浮着十几件宝光冲天的古器，却连个看守小妖都没有！你刚伸手，却见每一件古宝底下都牵着一根细若蛛丝的淡金雾线，一路飘向远方三大圣地方向。',
    choices: [
      { id: 'trace_thread', label: '按住贪心，顺着雾线追查宝光的古怪来历', hint: '识破诱饵陷阱，不给老祖喂威压', tag: 'investigate', effect: { discoverLaw: 'tan_lan_mi_wu', xp: 50 } },
      { id: 'grab_bait', label: '管他什么雾线！先挑最亮那件无主古宝塞进包里！', hint: '立刻多一笔肥宝，但暗中给老祖叠威压', tag: 'greedy', effect: { takeBait: true, lootMul: 0.28, xp: 40 } },
      { id: 'walk_past', label: '冷笑一声转身就走，专心采路边普通灵草', hint: '清心寡欲，稳拿少许干净特产', tag: 'safe', effect: { lootMul: 0.14, xp: 55 } },
    ],
  },
  {
    id: 'evt_tanlan_2', title: '流霞宝匣拦路诱心', category: 'dark_hazard', darkLaw: 'tan_lan_mi_wu', requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '通往圣地的必经石阶正中，竟大刺刺摆着一口金光万丈的流霞宝匣，匣盖半开露出满箱星砂与古玉。一阵甜腻香气直往你鼻子里钻，脑海里隐隐有个声音催促：“拿走吧，没人看见……”',
    choices: [
      { id: 'kick_box', label: '一脚踢翻宝匣并斩断雾丝，彻底看破迷雾！', hint: '识破贪婪迷雾，提振道心涨修为', tag: 'investigate', effect: { discoverLaw: 'tan_lan_mi_wu', xp: 65 } },
      { id: 'loot_box', label: '不拿白不拿！把整箱流霞重宝一扫而空', hint: '暴赚一笔特产，但贪雾缠身极度危险', tag: 'greedy', effect: { takeBait: true, lootMul: 0.34, xp: 35 } },
    ],
  },
  {
    id: 'evt_tanlan_3', title: '当面碎饵反震雾源', category: 'dark_counter', darkLaw: 'tan_lan_mi_wu', requiresKnown: true, actMin: 2, actMax: 3,
    narrative: '既已看破这些发光重宝全是护界老祖用来叠威压的鱼饵，你干脆找出一枚残损假饵，反刻一枚破障雷印——等站到老祖面前，当着他的面一把捏碎，让贪雾顺着丝线倒灌回去反震他！',
    choices: [
      { id: 'shatter_bait', label: '领悟「祭饵破障」！反手削弱老祖与界心攻防', hint: '破律高光：清空贪雾惩戒并令强敌攻防倒减 12%！', tag: 'counter', effect: { breakLaw: 'tan_lan_mi_wu', clearBait: true, xp: 95 } },
      { id: 'trade_clean', label: '将路边干净灵材整理入囊，稳固心境冲关', hint: '稳步进境并获一笔干净特产', tag: 'safe', effect: { xp: 75, lootMul: 0.22 } },
    ],
  },

  // --- 8. 因果血税 (yin_guo_xue_shui) ---
  {
    id: 'evt_xueshui_1', title: '红线缠城丧鼓闷响', category: 'dark_clue', darkLaw: 'yin_guo_xue_shui', requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '行过{region}青石长街，一名嚣张的本土世家少爷带着家丁当街推搡你，腰间挂着沉甸甸的储物袋。可你刚按上剑柄，整条街屋檐上竟同时亮起蛛网般的暗红丝线，云层深处传来一声沉闷丧鼓！',
    choices: [
      { id: 'observe_redline', label: '松开剑柄，借灵目细看那红线竟直连九霄界心！', hint: '看破杀人充能给造物主的阴谋', tag: 'investigate', effect: { discoverLaw: 'yin_guo_xue_shui', xp: 50 } },
      { id: 'kill_noble', label: '区区土著也敢嚣张？一巴掌拍死抢他储物袋！', hint: '爽抢肥宝，但血债缠身且给造物主充权柄！', tag: 'kill', effect: { killNative: true, lootMul: 0.26, xp: 50 } },
      { id: 'debate_dao', label: '笑道不与小辈计较，反手露两手神通折服众人', hint: '零血债，收编 1 名本界盟友助战', tag: 'mercy', effect: { ally: 1, clueBoost: 0.50, xp: 55 } },
    ],
  },
  {
    id: 'evt_xueshui_2', title: '血云追猎域外屠夫', category: 'dark_hazard', darkLaw: 'yin_guo_xue_shui', requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '{region}郊外惨叫震天——一名比你早进界的域外魔修刚屠光了一座土著村庄，正得意洋洋清点赃物，头顶红线骤然汇成血云，一道紫黑天雷精准劈下将他烧得魂飞魄散！',
    choices: [
      { id: 'bury_villagers', label: '默默敛尸立碑，彻底看透此界因果血税铁律', hint: '识破法则并赢得幸存土著死忠相随', tag: 'mercy', effect: { discoverLaw: 'yin_guo_xue_shui', ally: 1, xp: 60 } },
      { id: 'rob_corpse', label: '趁血云散去，顺手把魔修跟村里剩下的灵石全摸走', hint: '捞一笔横财，但恐沾染少许血气', tag: 'greedy', effect: { lootMul: 0.28, hpDelta: -0.10, xp: 45 } },
    ],
  },
  {
    id: 'evt_xueshui_3', title: '高台论道引土著倒戈', category: 'dark_counter', darkLaw: 'yin_guo_xue_shui', requiresKnown: true, actMin: 2, actMax: 3,
    narrative: '你索性在{region}城头支起香案公开讲道三日，将域外高阶心法倾囊相授！本界数十名被三大老祖压迫已久的年轻才俊热泪盈眶，纷纷拔剑请缨：“道友仁义，愿随你共伐那群吸髓老魔！”',
    choices: [
      { id: 'rally_natives', label: '结盟倒戈！止杀论道令每位土著盟友助战 +7% 战力', hint: '破律高光：零血债且直接获得 2 位本土奇才助阵！', tag: 'counter', effect: { breakLaw: 'yin_guo_xue_shui', ally: 2, xp: 90 } },
      { id: 'ask_intel', label: '请他们画出假圣地暗图并稳步打坐突破', hint: '直接探明假圣地死局位置 + 大涨修为！', tag: 'scout_sanctuary', effect: { breakLaw: 'yin_guo_xue_shui', revealFakeSanctuary: true, xp: 75 } },
    ],
  },

  // =======================================================================
  // B. 第一幕入境 · 五域初探与宗门/黑市奇遇（8 张）
  // =======================================================================
  {
    id: 'evt_act1_stele', title: '界门残碑血字未干', category: 'act1_arrival', darkLaw: null, requiresKnown: false, actMin: 1, actMax: 1,
    narrative: '刚踏出空间裂隙落脚{region}，迎面便是一块布满刀劈斧砍痕的界门残碑。碑面上层层叠叠刻满前人临终血字，有的咒骂天道阴毒，有的画出半幅粗糙地图，空气里还残留着淡淡焦糊味。',
    choices: [
      { id: 'read_stele', label: '逐字研读残碑血字，推演本界暗法则端倪', hint: '极高概率查明一条隐藏暗法则！', tag: 'investigate', effect: { clueBoost: 0.95, xp: 45 } },
      { id: 'rush_cultivate', label: '弱者才看遗言！立刻找处灵脉闭关抢占先机', hint: '快速冲修为，略耗寿元', tag: 'bold', effect: { cultivateHard: true } },
      { id: 'scout_area', label: '先在界门附近打探五域格局，顺手采些灵草', hint: '稳健起步，攒一笔特产与修为', tag: 'safe', effect: { lootMul: 0.22, xp: 55 } },
    ],
  },
  {
    id: 'evt_act1_sect_recruit', title: '三宗山门同日招徒', category: 'act1_arrival', darkLaw: null, requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '{region}白玉广场旌旗招展，本界三大宗门同日开山收徒：「{sect0}」金钟齐鸣、豪气干云，承诺拜入即享海量灵泉；「{sect1}」中规中矩；角落里「{sect2}」的破旗在风里哗啦乱响，只有一位眯眼老道守着半盏残灯。',
    choices: [
      { id: 'pick_sect0', label: '拜入第一大宗「{sect0}」享最快进境', hint: '修为涨得最猛，但小心盛极藏奸', tag: 'greedy', effect: { joinSect: 0, xp: 85 } },
      { id: 'pick_sect1', label: '拜入中流名门「{sect1}」稳扎稳打', hint: '平稳扎实，无甚暗坑', tag: 'safe', effect: { joinSect: 1, xp: 60 } },
      { id: 'pick_sect2', label: '走向破败的「{sect2}」，听残灯老道讲旧闻', hint: '进境稍慢，但极易挖出本界隐秘！', tag: 'investigate', effect: { joinSect: 2, clueBoost: 0.75, xp: 48 } },
    ],
  },
  {
    id: 'evt_act1_teahouse', title: '中州茶楼听三大老祖秘闻', category: 'act1_arrival', darkLaw: null, requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '走进{region}最热闹的醉仙茶楼，说书人惊堂木一拍，正唾沫横飞讲着本界三位护界老祖——「{g0}」「{g1}」「{g2}」的发家血史，角落几个老江湖正压低声音议论哪座圣地其实是空的死局。',
    choices: [
      { id: 'buy_wine', label: '打两壶好酒请角落老江湖细说圣地虚实', hint: '极高概率查出哪座是假圣地埋伏！', tag: 'scout_sanctuary', effect: { revealFakeSanctuary: true, xp: 45 } },
      { id: 'listen_law', label: '留神听茶客抱怨本界古怪天象，记下线索', hint: '大幅推进暗法则识破进度', tag: 'investigate', effect: { clueBoost: 0.80, xp: 50 } },
      { id: 'rob_drunk', label: '趁散修喝醉顺手摸走他腰间储物袋', hint: '小赚一笔特产，但略增仇恨', tag: 'greedy', effect: { lootMul: 0.24, xp: 35 } },
    ],
  },
  {
    id: 'evt_act1_spring', title: '荒谷无名灵泉', category: 'act1_arrival', darkLaw: null, requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '沿着{region}兽径往里走，竟在藤蔓后撞见一眼冒着莹白雾气的无名灵泉。泉底沉着几块天然星髓，岸边草丛里还隐约插着半截断掉的域外探测阵旗。',
    choices: [
      { id: 'soak_steady', label: '先验泉水无毒，再安心静坐稳步冲境', hint: '稳妥大涨修为并微复气血', tag: 'safe', effect: { cultivateSteady: true, hpDelta: 0.10 } },
      { id: 'dive_hard', label: '一头扎进泉眼拼命吸纳灵气强冲死关！', hint: '修为暴涨，小心触发折寿等暗律', tag: 'bold', effect: { cultivateHard: true, xp: 35 } },
      { id: 'dig_marrow', label: '撬走泉底天然星髓，顺手检查断旗线索', hint: '收获一笔特产 + 少许线索', tag: 'stealth', effect: { lootMul: 0.24, clueBoost: 0.45, xp: 35 } },
    ],
  },
  {
    id: 'evt_act1_merchant', title: '雾中游商摊位', category: 'act1_arrival', darkLaw: null, requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '暮色四合时，{region}荒野路口挑起一盏青灯，斗笠游商面前摆着三样古怪物件：一本残破的《五域异象录》、一瓶红得发亮的秘血酒、还有一块沉甸甸的原界灵矿。',
    choices: [
      { id: 'take_book', label: '翻阅《五域异象录》，抄录暗法则蛛丝马迹', hint: '大幅增加暗法则识破进度', tag: 'investigate', effect: { clueBoost: 0.85, xp: 45 } },
      { id: 'take_ore', label: '低价收下原界灵矿留着出界换大钱', hint: '直接增厚战利品特产', tag: 'safe', effect: { lootMul: 0.26, xp: 35 } },
      { id: 'drink_wine', label: '一口闷掉秘血酒以酒催功', hint: '修为暴涨且提升战力，微损气血', tag: 'bold', effect: { xp: 85, powerDelta: 0.03, hpDelta: -0.08 } },
    ],
  },
  {
    id: 'evt_act1_old_battlefield', title: '上古界战残骸', category: 'act1_arrival', darkLaw: null, requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '{region}焦土之上横七竖八倒着上个纪元崩碎的法宝残片，一尊半截铜像手里仍紧攥着一枚发烫的剑意玉简，周围散落着好几块品相极佳的先天灵晶。',
    choices: [
      { id: 'study_jade', label: '屏息参悟铜像手中的古剑意玉简', hint: '大涨修为并小幅提升斗法战力', tag: 'safe', effect: { xp: 75, powerDelta: 0.025 } },
      { id: 'collect_crystals', label: '先把满地先天灵晶装满乾坤袋再说', hint: '获得丰厚特产，适合游侠摸金', tag: 'stealth', effect: { lootMul: 0.30, xp: 40 } },
      { id: 'search_remains', label: '细查古尸死因，比对本界暗法则痕迹', hint: '高概率识破一条未知暗法则', tag: 'investigate', effect: { clueBoost: 0.80, xp: 50 } },
    ],
  },
  {
    id: 'evt_act1_wandering_elder', title: '荒庙偶遇落魄老修', category: 'act1_arrival', darkLaw: null, requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '避雨躲进{region}一座漏风破庙，篝火旁烤着红薯的独臂老修扫了你一眼，嗤笑道：“又来个天外过江龙？看你面善，拿点干粮换我一句保命忠告，还是拔刀把我这把老骨头顺手砍了？”',
    choices: [
      { id: 'share_food', label: '递上灵果好酒，诚恳请教保命忠告', hint: '获暗法则关键线索 + 结交土著盟友', tag: 'mercy', effect: { clueBoost: 0.70, ally: 1, xp: 50 } },
      { id: 'rob_elder', label: '独臂老怪必藏私货！直接动手抢他储物袋', hint: '强抢特产，但留下土著血债！', tag: 'kill', effect: { killNative: true, lootMul: 0.26, xp: 55 } },
      { id: 'meditate_fire', label: '拱手道谢后自顾围火打坐调息', hint: '安全回血并稳增修为', tag: 'safe', effect: { hpDelta: 0.18, xp: 55 } },
    ],
  },
  {
    id: 'evt_act1_spirit_vein', title: '地脉裂隙灵气喷涌', category: 'act1_arrival', darkLaw: null, requiresKnown: false, actMin: 1, actMax: 2,
    narrative: '脚下大地微微一颤，{region}崖缝间忽然喷出一道三丈高的乳白灵柱，方圆十里灵兽惊走，显然是一处刚孕育成熟的微型地脉泉眼，可惜动静不小，恐引来巡山守卫。',
    choices: [
      { id: 'cultivate_steady', label: '在外围敛息吐纳，吸个七分饱见好就收', hint: '稳步冲境，安全不惹祸', tag: 'safe', effect: { cultivateSteady: true } },
      { id: 'cultivate_hard', label: '盘坐灵柱正中心狂吞灵气硬冲大境！', hint: '极高修为进境，但易触暗律或警报', tag: 'bold', effect: { cultivateHard: true, xp: 30 } },
      { id: 'jar_aura', label: '取出空玉瓶装满纯灵液留着带出界卖钱', hint: '稳稳增厚特产收入', tag: 'stealth', effect: { lootMul: 0.28, xp: 40 } },
    ],
  },

  // =======================================================================
  // C. 第二幕游历 · 本土恩怨、巡界暗险、破律筹谋与奇遇（10 张）
  // =======================================================================
  {
    id: 'evt_act2_patrol', title: '护界执法队封路盘查', category: 'act2_adventure', darkLaw: null, requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '刚出{region}山口，一队身披玄铁甲的圣地巡界执法卫策马围拢过来，领队百夫长手按腰刀眼神如鹰：“奉「{g0}」法旨，近日有域外贼子混入五域！报上宗门籍贯，交出路引查验！”',
    choices: [
      { id: 'bluff_native', label: '亮出本界宗门腰牌从容周旋，套出圣地布防', hint: '若机敏可蒙混过关并获情报', tag: 'stealth', effect: { clueBoost: 0.55, xp: 55, patrolRisk: 0.15 } },
      { id: 'fight_patrol', label: '先发制人杀穿执法队，抢光他们的军饷灵石！', hint: '夺肥宝与修为，但结血债且恐受伤', tag: 'kill', effect: { killNative: true, lootMul: 0.28, xp: 70, hpDelta: -0.14 } },
      { id: 'bribe_guard', label: '悄悄塞块灵石打点百夫长，顺口打听哪座圣地是空的', hint: '破小财消灾，有机会直接探明假圣地！', tag: 'scout_sanctuary', effect: { revealFakeSanctuary: true, xp: 45 } },
    ],
  },
  {
    id: 'evt_act2_duel_clan', title: '土著世家拦路夺宝', category: 'act2_adventure', darkLaw: null, requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '你在{region}刚挖出一株百年火灵芝，背后便跃出五名锦衣土著子弟，领头青年冷哼：“外乡泥腿子，这片山头是我们王家承包的，识相的把灵芝放下磕三个头！”',
    choices: [
      { id: 'spare_convince', label: '点到为止震飞他们兵刃，不伤性命反赠半株结善缘', hint: '零血债，赢得本土世家敬畏并收盟友', tag: 'mercy', effect: { ally: 1, lootMul: 0.14, xp: 60 } },
      { id: 'slaughter_clan', label: '找死！连人带家丁一锅端了，灵芝财物全归我！', hint: '大赚特产与修为，但种下深重土著血债', tag: 'kill', effect: { killNative: true, lootMul: 0.30, xp: 75 } },
      { id: 'slip_smoke', label: '丢出一把迷烟符带着整株火灵芝扬长而去', hint: '不结仇又能拿满特产', tag: 'stealth', effect: { lootMul: 0.25, xp: 45 } },
    ],
  },
  {
    id: 'evt_act2_black_auction', title: '地底鬼市秘密拍卖', category: 'act2_adventure', darkLaw: null, requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '钻进{region}荒井下的隐秘鬼市，台上戴着青铜面具的拍主敲响铜锣：“今夜压轴三样——三大圣地其中一座的真假暗图、一卷前辈留下的破律手札、以及一件发光的无主上古秘宝！”',
    choices: [
      { id: 'bid_notes', label: '拍下前辈破律手札，印证本界隐藏暗法则', hint: '若已有已知暗法则可直接破律，否则推进识破！', tag: 'investigate', effect: { smartBreakOrClue: true, xp: 60 } },
      { id: 'bid_map', label: '拿下圣地真假暗图，绝不踩造物主的假圣地坑！', hint: '直接锁定假圣地死局位置', tag: 'scout_sanctuary', effect: { revealFakeSanctuary: true, xp: 55 } },
      { id: 'bid_treasure', label: '拍下那件光芒刺眼的无主上古秘宝！', hint: '大笔特产，小心暗藏贪雾诱饵', tag: 'greedy', effect: { takeBait: true, lootMul: 0.32, xp: 40 } },
    ],
  },
  {
    id: 'evt_act2_wounded_prodigy', title: '重伤逃亡的本土天骄', category: 'act2_adventure', darkLaw: null, requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '夜雨里，一名浑身浴血的年轻刀客撞进你藏身的山洞，身后追兵火把绵延三里！他喘息道：“我是「{g1}」门下叛逃的弟子，只因撞破师门勾结天道的丑事才遭追杀！救我一命，我告诉你老祖的命门！”',
    choices: [
      { id: 'save_prodigy', label: '替他包扎藏匿并引开追兵，结为生死同盟', hint: '获强力土著盟友 + 识破暗律线索', tag: 'mercy', effect: { ally: 1, clueBoost: 0.70, xp: 65 } },
      { id: 'hand_over', label: '顺手宰了他搜走贴身重宝，不惹追兵麻烦', hint: '拿重宝，但触发土著杀戮血债', tag: 'kill', effect: { killNative: true, lootMul: 0.28, xp: 55 } },
      { id: 'ask_secret_go', label: '只逼问出圣地暗道后便各自逃命，互不相欠', hint: '安全获知假圣地动向并稳步增修为', tag: 'stealth', effect: { revealFakeSanctuary: true, xp: 55 } },
    ],
  },
  {
    id: 'evt_act2_cold_pond', title: '寒玉洗髓古潭', category: 'act2_adventure', darkLaw: null, requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '{region}深涧藏着一口冰蓝古潭，潭底阵纹天然流转，显然是千年前某位飞升大能遗留的洗髓池。此时四周寂静无人，唯有水面飘着几朵千年冰莲。',
    choices: [
      { id: 'wash_marrow', label: '入潭洗髓伐毛，彻底稳固气血与斗法根基', hint: '回复可观气血并永久微增战力！', tag: 'safe', effect: { hpDelta: 0.26, powerDelta: 0.03, xp: 55 } },
      { id: 'push_realm', label: '借寒潭灵力强行冲破本界高阶大境界！', hint: '大幅提升修为，略耗寿元', tag: 'bold', effect: { cultivateHard: true, xp: 40 } },
      { id: 'pick_lotus', label: '采光潭面千年冰莲塞进储物戒再走', hint: '收获丰厚特产', tag: 'stealth', effect: { lootMul: 0.30, xp: 45 } },
    ],
  },
  {
    id: 'evt_act2_broken_shrine', title: '失落古祠内的破律碑', category: 'act2_adventure', darkLaw: null, requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '拨开{region}半人高的荒草，一座供奉着无面神像的古祠赫然在目。供桌底下藏着一位不知哪代先行者刻下的《破律心得》，字字泣血，似乎正针对这座世界的隐藏规则！',
    choices: [
      { id: 'study_counter', label: '逐句参悟破律心得，融会贯通反制之法！', hint: '若已有已知暗法则立刻破律，否则推进识破', tag: 'investigate', effect: { smartBreakOrClue: true, xp: 70 } },
      { id: 'take_offerings', label: '搬走神像底下的金器灵玉，实惠最要紧', hint: '直接获厚重特产', tag: 'greedy', effect: { lootMul: 0.28, xp: 35 } },
    ],
  },
  {
    id: 'evt_act2_ancient_portal', title: '残破古传送阵赌机缘', category: 'act2_adventure', darkLaw: null, requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '{region}石室里亮着一座忽明忽暗的上古传送阵，阵盘上刻着“秘藏库”三字，但阵纹缺了一角，贸然踏入可能直落满仓灵材的宝库，也可能被空间乱流震伤半条命。',
    choices: [
      { id: 'repair_first', label: '花些心思补全残缺阵纹，稳妥开启外层宝阁', hint: '安全拿到一笔特产并涨修为', tag: 'safe', effect: { lootMul: 0.24, xp: 60 } },
      { id: 'jump_in', label: '富贵险中求！直接一头跳进传送阵赌大运！', hint: '高风险高回报：大概率暴富冲境，小概率遭空间反噬', tag: 'bold', effect: { gamblePortal: true } },
    ],
  },
  {
    id: 'evt_act2_spy_letter', title: '截获圣地密信飞鸽', category: 'act2_adventure', darkLaw: null, requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '一只浑身雪白的传讯灵隼从{region}上空掠过，翅下系着漆封铜管，正是「{g0}」与「{g2}」之间往来的绝密军情！',
    choices: [
      { id: 'shoot_read', label: '弹指击落灵隼拆阅密信，摸清假圣地与暗律底牌', hint: '直接探明假圣地位置并涨暗法则线索！', tag: 'scout_sanctuary', effect: { revealFakeSanctuary: true, clueBoost: 0.60, xp: 55 } },
      { id: 'ignore_cultivate', label: '免得打草惊蛇引来老祖警觉，找个山洞静修冲境', hint: '绝对安全，稳健涨修为', tag: 'safe', effect: { cultivateSteady: true } },
    ],
  },
  {
    id: 'evt_act2_herb_cliff', title: '绝壁赤髓灵矿', category: 'act2_adventure', darkLaw: null, requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '悬崖半腰露出一条拳头粗的赤髓灵矿，旁边还结着两枚散发清香的护心灵果——但崖下雾气翻涌，隐约传来护山傀儡巡逻的金属咔嚓声。',
    choices: [
      { id: 'stealth_mine', label: '趁傀儡转身空当悄声采矿，拿够便溜', hint: '稳收一笔高价值特产，适合游侠', tag: 'stealth', effect: { lootMul: 0.30, xp: 45, patrolRisk: 0.16 } },
      { id: 'eat_fruit', label: '摘下护心灵果当场吞服调理经脉（天然灵果非丹药！）', hint: '安全回复气血，不怕逆丹毒！', tag: 'safe', effect: { hpDelta: 0.28, xp: 50 } },
      { id: 'smash_puppet', label: '直接砸烂巡山傀儡，矿果全包顺便练手！', hint: '高修为与丰厚特产，但恐吃傀儡反击', tag: 'bold', effect: { lootMul: 0.32, xp: 75, hpDelta: -0.14 } },
    ],
  },
  {
    id: 'evt_act2_rival_raider', title: '荒道狭路遇同行劫主', category: 'act2_adventure', darkLaw: null, requiresKnown: false, actMin: 2, actMax: 3,
    narrative: '拐过{region}山弯，迎面撞上一名同样来自域外的蒙面劫主。对方手按法宝满脸戒备，沉声开口：“别误会，咱俩的目标都是界心天宫那座肥池子！不如交换一条情报，各自省一条命？”',
    choices: [
      { id: 'trade_intel', label: '爽快互通有无！换取本界暗法则或破律诀窍', hint: '高效推进识破/破律进度', tag: 'investigate', effect: { smartBreakOrClue: true, xp: 55 } },
      { id: 'spar_together', label: '切磋三招互相拆解对手招路，顺便打听假圣地', hint: '涨修为且小幅增强斗法战力', tag: 'safe', effect: { xp: 70, powerDelta: 0.025 } },
      { id: 'ambush_rival', label: '同行是冤家！趁他放松直接暗算抢他包袱', hint: '险恶一搏：夺取特产但可能挂彩', tag: 'greedy', effect: { lootMul: 0.26, hpDelta: -0.16, xp: 50 } },
    ],
  },

  // =======================================================================
  // D. 第三幕决战前夜 · 圣地摸底、先锋魂印与界心冲刺（6 张）
  // =======================================================================
  {
    id: 'evt_act3_sanctuary_scout', title: '圣地外围暗哨露破绽', category: 'act3_endgame', darkLaw: null, requiresKnown: false, actMin: 3, actMax: 3,
    narrative: '三大圣地已遥遥在望，天边劫云低垂。你在山脊伏草观察半晌，忽然察觉其中一座圣地门口虽然旌旗最密，运粮车辙却轻得反常——莫非正是造物主暗设的「假圣地死局」？！',
    choices: [
      { id: 'confirm_decoy', label: '放出神念细探车辙，彻底坐实假圣地位置！', hint: '锁死假圣地真身，上门反阴老祖先扣他 8% 血！', tag: 'scout_sanctuary', effect: { revealFakeSanctuary: true, xp: 60 } },
      { id: 'gather_qi', label: '不管真假，就地调息把状态提到顶峰准备强攻！', hint: '大幅回复气血并强化战意', tag: 'safe', effect: { hpDelta: 0.24, powerDelta: 0.03, xp: 55 } },
    ],
  },
  {
    id: 'evt_act3_pioneer_seal', title: '前代先锋遗骨留魂印', category: 'act3_endgame', darkLaw: null, requiresKnown: false, actMin: 3, actMax: 3,
    narrative: '通往界心天宫的古栈道旁，一具盘膝而坐的域外先锋遗骸仍散发着不屈金光。他临死前把毕生对本界护界大阵的拆解感悟刻在佩剑上，正等待后来者继承！',
    choices: [
      { id: 'inherit_seal', label: '叩首承接先锋魂印，借其破阵感悟增幅己身！', hint: '战力提升 +4% 并大涨修为！', tag: 'safe', effect: { powerDelta: 0.04, xp: 85 } },
      { id: 'take_gear', label: '收殓遗骨并带走他留下的高阶灵宝特产', hint: '收获丰厚特产，见好就收也不亏', tag: 'stealth', effect: { lootMul: 0.34, xp: 50 } },
    ],
  },
  {
    id: 'evt_act3_war_letter', title: '护界老祖亲发战书', category: 'act3_endgame', darkLaw: null, requiresKnown: false, actMin: 3, actMax: 3,
    narrative: '一道火红剑符轰然钉在你脚前三寸，展开竟是「{g0}」亲笔血书：“域外鼠辈，闻你在我界四处兴风作浪！三日之内敢不敢来我「{sanc0}」堂堂正正接老夫三招？！”',
    choices: [
      { id: 'analyze_letter', label: '细看剑符字迹里的法力破绽，摸清老祖招路', hint: '借机破律或看透弱点，战力 +3%！', tag: 'investigate', effect: { smartBreakOrClue: true, powerDelta: 0.03, xp: 70 } },
      { id: 'burn_letter', label: '嗤笑撕碎战书！借这股煞气磨砺杀意冲境', hint: '大涨修为，准备决战', tag: 'bold', effect: { xp: 95, powerDelta: 0.02 } },
    ],
  },
  {
    id: 'evt_act3_palace_omen', title: '界心天宫金光撕裂苍穹', category: 'act3_endgame', darkLaw: null, requiresKnown: false, actMin: 3, actMax: 3,
    narrative: '九霄之上云海炸开，一座悬浮在万道灵脉交汇处的琉璃天宫缓缓显形——造物主倾注海量仙晶、器魂、近海异料与世界本源堆砌的催熟池就在其中，连呼吸都能闻到令人发狂的滔天宝气！',
    choices: [
      { id: 'temper_heart', label: '压下躁动稳固元神，把气血法力调至巅峰', hint: '大幅回血并涨修为，备战最终大决战', tag: 'safe', effect: { hpDelta: 0.25, xp: 75 } },
      { id: 'skim_edge', label: '趁天宫灵气外溢，先在外围卷走一波散逸奇珍', hint: '稳捞一笔厚利，游侠绝佳撤退前收割', tag: 'stealth', effect: { lootMul: 0.35, xp: 45 } },
    ],
  },
  {
    id: 'evt_act3_final_wind', title: '末劫罡风起于五域', category: 'act3_endgame', darkLaw: null, requiresKnown: false, actMin: 3, actMax: 3,
    narrative: '天边开始剥落灰白碎屑，这方小世界即将迎来纪元尽头的坍缩萃取！街市凡人惊慌失措，山河灵脉正疯狂倒流回界心，留给域外客的时间已经不多了。',
    choices: [
      { id: 'final_break', label: '趁天地灵气倒流最后冲刺一把，磨锋备战！', hint: '冲刺大涨修为并微增战力', tag: 'bold', effect: { xp: 100, powerDelta: 0.03 } },
      { id: 'final_polish', label: '复盘已知情报补完最后一条破律绝招！', hint: '关键破律机会，补齐决战短板', tag: 'investigate', effect: { smartBreakOrClue: true, xp: 70 } },
      { id: 'pack_loot', label: '趁罡风未烈赶紧再装一囊奇珍，准备找机会撤离', hint: '高额特产，见好就收', tag: 'stealth', effect: { lootMul: 0.32, xp: 40 } },
    ],
  },
  {
    id: 'evt_act3_old_master_gift', title: '残灯老道赠最后锦囊', category: 'act3_endgame', darkLaw: null, requiresKnown: false, actMin: 3, actMax: 3,
    narrative: '大战将至，那位曾守在破败旧道脉的独臂老道竟悄悄拦住你的去路，递来一枚温热的古铜符：“造物主把我们一界生灵都当炼丹药材，我虽无力逆天，但这枚聚气符或许能帮你掀翻那座天宫。”',
    choices: [
      { id: 'accept_buff', label: '双手接过古铜符，铭记老道嘱托战力大振！', hint: '回血 20% 且斗法战力 +4%！', tag: 'mercy', effect: { hpDelta: 0.20, powerDelta: 0.04, ally: 1, xp: 65 } },
      { id: 'ask_decoy', label: '请老道最后指明假圣地与暗律死穴', hint: '同时探明假圣地并推进破律！', tag: 'scout_sanctuary', effect: { revealFakeSanctuary: true, smartBreakOrClue: true, xp: 60 } },
    ],
  },
];

/** 把事件卡模板里的占位符动态替换成当前活世界的真实地名、宗门名和老祖名！ */
export function renderEventCard(card, world, exp) {
  const curRegion = world.regions[exp.regionIdx % world.regions.length] || world.regions[0];
  const g0 = world.guardians[0];
  const g1 = world.guardians[1];
  const g2 = world.guardians[2];
  const s0 = world.sects[0];
  const s1 = world.sects[1];
  const s2 = world.sects[2];

  const repl = (str) => String(str || '')
    .replaceAll('{world}', world.name)
    .replaceAll('{region}', curRegion?.name || '无名荒域')
    .replaceAll('{sect0}', s0?.name || '第一仙宗')
    .replaceAll('{sect1}', s1?.name || '中流名门')
    .replaceAll('{sect2}', s2?.name || '旧道遗脉')
    .replaceAll('{g0}', g0?.name || '护界老祖')
    .replaceAll('{g1}', g1?.name || '护界老祖')
    .replaceAll('{g2}', g2?.name || '护界老祖')
    .replaceAll('{sanc0}', g0?.sanctuaryName || '古圣地')
    .replaceAll('{sanc1}', g1?.sanctuaryName || '古圣地')
    .replaceAll('{sanc2}', g2?.sanctuaryName || '古圣地');

  return {
    id: card.id,
    title: repl(card.title),
    category: card.category,
    darkLaw: card.darkLaw || null,
    regionName: curRegion?.name || '无名荒域',
    regionTerrain: curRegion?.terrain || '',
    narrative: repl(card.narrative),
    choices: card.choices.map((c) => ({
      id: c.id,
      label: repl(c.label),
      hint: repl(c.hint),
      tag: c.tag,
    })),
  };
}

/** 按当前幕次 + 本界暗法则 + 探索者已知/未破律状态，智能派发 1 张不重复的高质量异界事件卡 */
export function selectExplorerEventCard(world, exp, rng) {
  const seen = exp.seenEventIds || [];
  const act = exp.act || 1;

  // 优先级 1：已识破某条暗法则但尚未破律（且进入第 2 幕或已走 >=2 步）→ 高概率弹出该法则专属【破律反杀高光卡】！
  const unbrokenKnown = world.darkLaws.filter((id) => exp.knownLaws.includes(id) && !exp.brokenLaws.includes(id));
  if (unbrokenKnown.length > 0 && exp.steps >= 1) {
    const counterCards = WORLD_EVENT_DECK.filter(
      (c) => c.category === 'dark_counter' && unbrokenKnown.includes(c.darkLaw) && !seen.includes(c.id)
    );
    if (counterCards.length > 0 && rng() < 0.56) {
      return pick(counterCards, rng);
    }
  }

  // 优先级 2：本界隐藏暗法则中尚未识破的 → 适度优先派出对应的【微末异象试探 / 深渊险境卡】（绝不剧透！）
  const unknownLaws = world.darkLaws.filter((id) => !exp.knownLaws.includes(id));
  if (unknownLaws.length > 0) {
    const lawCards = WORLD_EVENT_DECK.filter(
      (c) =>
        (c.category === 'dark_clue' || c.category === 'dark_hazard') &&
        unknownLaws.includes(c.darkLaw) &&
        act >= c.actMin &&
        act <= c.actMax &&
        !seen.includes(c.id)
    );
    if (lawCards.length > 0 && rng() < 0.52) {
      return pick(lawCards, rng);
    }
  }

  // 优先级 3：按当前幕次派发常规五域/本土恩怨/决战前夜事件卡
  const regularPool = WORLD_EVENT_DECK.filter(
    (c) =>
      !c.darkLaw &&
      act >= c.actMin &&
      act <= c.actMax &&
      !seen.includes(c.id) &&
      // 已经拜宗门后不再重复弹三宗招徒
      !(c.id === 'evt_act1_sect_recruit' && exp.sectIdx >= 0)
  );
  if (regularPool.length > 0) return pick(regularPool, rng);

  // 兜底：从所有非专属暗法则（或本界暗法则）且未禁用的事件里抽取，保证永不空卡！
  const fallbackPool = WORLD_EVENT_DECK.filter(
    (c) =>
      (!c.darkLaw || world.darkLaws.includes(c.darkLaw)) &&
      (!c.requiresKnown || exp.knownLaws.includes(c.darkLaw)) &&
      !(c.id === 'evt_act1_sect_recruit' && exp.sectIdx >= 0)
  );
  const unseenFallback = fallbackPool.filter((c) => !seen.includes(c.id));
  return pick(unseenFallback.length > 0 ? unseenFallback : fallbackPool, rng);
}
