/* 信通实训室 · 设备借还助手前端 */
const $ = (id) => document.getElementById(id);
const state = {
  overview: null, devices: [], records: [], modelMode: 'offline_stub',
  teachers: [], quickAction: 'checkout', draft: null,
};
const PROFILE_KEY = 'duty_profile_v1';
let PROFILE = { name: '', avatar: null, frame: 'none' };
try {
  const savedProfile = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}');
  if (savedProfile && typeof savedProfile === 'object') {
    PROFILE = {
      name: typeof savedProfile.name === 'string' ? savedProfile.name : '',
      // 旧版文字头像已下线，统一回落到新的默认头像
      avatar: savedProfile.avatar && savedProfile.avatar.type === 'img' && savedProfile.avatar.value ? savedProfile.avatar : null,
      frame: typeof savedProfile.frame === 'string' && savedProfile.frame ? savedProfile.frame : 'none',
    };
  }
} catch (e) { PROFILE = { name: '', avatar: null, frame: 'none' }; }

/* ---------- 国际化词典（界面语言，业务台账原文保持不变） ---------- */
const I18N = {
  zh: {
    appTitle: '信通实训室 · 设备借还助手', appTitleShort: '信通实训室',
    appSubShort: '设备借还助手', brandSub: '设备借还助手 · V1.1R',
    brandEditTip: '点击修改名称与头像', whaleTip: '左键互动 · 右键菜单（更换桌宠 / 动作 / 大小 / 隐藏）',
    restoreTip: '显示桌宠（Alt+W）', restoreBtn: '显示桌宠',
    handoverAt: '接班时点', asOf: '核对基准', asOfHandover: '接班时点 2026-12-18',
    asOfToday: '今天', initializing: '初始化中',
    modelOnline: '课程大模型已接入', modelOffline: '离线替身 · 真实模型未验证',
    navOverview: '数据总览', navAi: 'AI 整理', navSettings: '系统设置',
    navMaster: '基础资料维护', navFoot: '值班终端 · ONLINE', topSub: '实时设备借还状态看板',
    dashDeviceState: '设备状态统计', dashFlow: '借还流转', dashRatio: '台账占比',
    dashModelDist: '各型号设备分布', dashHistory: '各型号借还次数', dashKeyMetrics: '关键指标',
    panelAi: '自然语言整理 · 老师核对', panelAiTag: '先整理 → 再核对 → 后办理',
    aiLabel: '把同学的话或交班内容粘贴给助手', btnParse: '整理草稿', btnSample: '填入示例',
    aiHint: '整理只生成草稿，不会自动改账', parsing: '整理中…',
    navAsk: 'AI 提问', panelAsk: 'AI 提问 · 设备归还助手咨询', panelAskTag: '基于实时台账与规则作答',
    askStatusOn: (m) => `已接入课程大模型${m ? ' · ' + m : ''}`,
    askStatusOff: '未接入 API · 请先配置 .env',
    askSetupTitle: '请接入 API 后再使用 AI 提问',
    askSetupDesc: 'AI 提问与项目根目录的 .env 联动：配置好课程大模型并重启服务即可启用；未配置时这里只显示接入提示，不会发送任何请求。',
    askSetupSteps: '在项目根目录的 .env 中填入以下三项后重启服务：',
    askSetupFoot: '也可以复制 .env.example 为 .env 再填写；BASE_URL 只填到接口根路径，不含 /chat/completions。',
    askWelcome: '你好！我可以回答设备借还助手里的台账、借还记录和办理规则。点下面的示例问题，或直接输入你想问的。',
    askChipsLabel: '可以试试这些问题：',
    askPlaceholder: '例如：现在有哪些设备在外没还？',
    askSend: '提问', askClear: '清空对话', askSending: '正在思考…', askYou: '我', askBot: '助手',
    askEmpty: '请先输入问题', askErrNoApi: '请接入 API：请先在 .env 中配置课程大模型',
    askErrModel: '模型调用失败，请检查 .env 配置或稍后重试：',
    askHint: '回答只依据当前台账与规则生成，不会修改任何记录；办理借还请到「快捷办理」。',
    askTest: '测试连接', askTesting: '测试中…',
    askTestOk: (m, ms) => `连接正常 · ${m} · ${ms} ms`,
    askTestFail: '连接失败，原因如下：',
    panelQuick: '快捷办理', panelQuickTag: '单件签认', tabCheckout: '借出登记', tabCheckin: '点收归还',
    btnQuickSubmit: '确认交付并借出', btnQuickCheckin: '确认点收并归还',
    panelDevices: '设备矩阵', panelRecords: '登记簿流水',
    legendIn: '在柜', legendOut: '在外', legendOverdue: '逾期',
    stateAll: '全部状态', stateOverdue: '已逾期', stateReturned: '已点收',
    thRef: '页码行号', thAsset: '资产编号', thDevice: '设备 / 型号', thBorrower: '借用人',
    thPurpose: '用途', thCheckoutAt: '借出签认', thDue: '约定归还', thCheckinAt: '点收签认',
    thStatus: '状态', thOp: '操作',
    quickStatusHeld: (a, b) => `${a} 由 ${b} 持有且尚未点收，不能再次借出`,
    quickStatusAvail: (a, loc) => `${a} 当前在柜，可办理借出（归位：${loc}）`,
    quickStatusNone: (a) => `${a} 没有未点收记录，无需点收`,
    quickStatusOut: (a, b, ref, due) => `${a} 在外：${b} / ${ref} / 约定 ${due}`,
    labelBorrower: '借用人（化名）', labelDue: '约定归还日', labelPurpose: '用途',
    labelTeacher: '经手老师', labelCheckinTeacher: '点收老师', labelCheckinAt: '点收时间',
    labelCheckoutAt: '借出签认时间',
    aiInputPh: '例：黄博远想借 ESP32，DK-06，串口联调，下周一送回',
    borrowerPh: '如：林婉晴', purposePh: '如：串口调试',
    deviceFilterPh: '筛选编号 / 型号 / 借用人', recordQPh: '搜索编号 / 借用人 / 用途 / 页码行号',
    draftOk: '依据充分 · 待老师核对', draftReview: '需核对补充 · 未改账', draftFailed: '整理失败 · 未改账',
    sourceModel: '课程大模型', sourceStub: '离线替身',
    intentCheckout: '借出', intentCheckin: '点收归还', intentQuery: '查询', intentUnknown: '未识别',
    evidenceLabel: '原文依据：', candidatesLabel: '候选编号：', draftIntent: '办理意图',
    draftAsset: '资产编号（按实物贴纸）', draftSelect: '请选择', draftConfirm: '核对无误，确认办理',
    draftClear: '清空草稿', detectedIntent: '识别意图：',
    modalTitle: '设备详情', btnClose: '关闭',
    kvAssetLoc: '资产编号 / 归位位置', kvCurrentState: '当前状态',
    kvCheckoutDue: '借出签认 / 约定归还', kvHistoryCount: '累计登记', entryUnit: '笔',
    editTitlePrefix: '核对更正', kvDevice: '设备', editBorrower: '借用人（化名）',
    editPurpose: '用途', editDue: '约定归还日', editCheckoutAt: '借出签认时间',
    editCheckinAt: '点收签认时间（留空=未点收）', editCheckinTeacher: '点收老师',
    editSave: '保存更正（留痕）', editCancel: '取消',
    compMenuHead: '桌宠 · 组件菜单', menuPet: '🐾 更换桌宠', menuAction: '💫 桌宠动作', menuSize: '📐 显示大小',
    actionPanelTitle: '选择桌宠动作（按分类）', actionAuto: '自动表演', actionAutoShort: '自动',
    menuRandom: '🎲 随机表演', menuFeed: '🍰 投喂桌宠', menuPetGallery: '🎭 动作图鉴', menuAuto: '🔀 随机自动播放', menuWorkLink: '💻 工作状态联动',
    actionCatAll: '全部', petGalleryPlay: '悬停播放', petGalleryNow: '当前',
    menuHide: '🙈 隐藏桌宠', menuCursor: '🖱️ 鼠标皮肤',
    menuBubble: '💬 气泡提示', menuReset: '↺ 恢复默认桌宠',
    menuSettings: '⚙️ 系统设置', pageMenuHead: '界面快捷菜单', pageRefresh: '🔄 刷新页面',
    pageCompact: '▦ 紧凑布局', pageReducedMotion: '✨ 减少动效（护眼）',
    cursorGalleryBtn: '🔍 查看全部光标状态', cursorGalleryTitle: '鼠标皮肤 · 全部光标状态',
    cursorGalleryHint: '当前皮肤的全部指针形态，均按完整角色等比呈现，无裁切。',
    skinPanelTitle: '选择桌宠（5 款）', sizePanelTitle: '选择桌宠显示大小',
    sizeSmall: '小', sizeMedium: '中', sizeLarge: '大',
    menuFixed: '📌 固定位置', menuResetPos: '↩ 回到右上角',
    settingsTitle: '⚙ 系统设置', setTheme: '外观主题', setLang: '界面语言',
    setCursor: '鼠标皮肤', setCursorSize: '光标大小', cursorPreview: '当前指针预览', setPet: '桌宠',
    setCursorFx: '特效开关', optCursorFx: '按压光效', optDragFx: '拖曳残影',
    toastCursorFxOn: '已开启按压光效', toastCursorFxOff: '已关闭按压光效',
    toastDragFxOn: '已开启拖曳特效', toastDragFxOff: '已关闭拖曳特效',
    setCharSize: '桌宠大小', setExtra: '实用选项', setReset: '↺ 恢复默认设置',
    optAnimations: '角色动作特效', optCharAnim: '动态桌宠（帧动画）', optCharAutoAction: '随机自动播放', optPetWork: '工作状态联动', optBubble: '气泡提示',
    optCursor: '鼠标皮肤', optMovable: '可拖动（默认开启）', optCompact: '紧凑布局',
    optReducedMotion: '减少动效（护眼）',
    petPanelTitle: '选择桌宠（5 款）', petGalleryTitle: '桌宠 · 动作图鉴',
    petGalleryBtn: '🎭 查看全部动作', petGalleryLabel: '动作图鉴',
    petGalleryHint: '按分类查看全部动作；鼠标悬停播放预览，点击即让桌宠当场表演。',
    petGalleryEmpty: '该分类暂无动作',
    petRuleTitle: '动作规则', petRule: '默认开启「随机自动播放」：一开始就从待机动作里随机挑选，之后每隔 8–18 秒在待机、玩耍、小动作、移动、点击回应、换装、转向之间随机切换；单击 = 点击回应中随机一种，拖拽 = 拖曳动作，工作忙碌 = 工作状态动作；悬停会打招呼，右键可投喂；同分类内洗牌抽取，每个动作都会轮到。',
    toastPetSwitched: '已切换桌宠：', toastPetAction: '正在表演：', toastPetDefault: '已恢复默认桌宠',
    langZh: '简体中文', langHant: '繁體中文', langEn: 'English',
    kpiTotal: '台账设备总数', kpiTotalSub: '按资产编号认实物',
    kpiOut: '当前在外（未点收）', kpiOutSub: '未收回不可再借',
    kpiOverdue: '约定日已过', kpiOverdueSub: '到期不等于已归还', kpiToday: '当日办理笔数',
    todaySub: (a, b) => `借出 ${a} · 点收 ${b}`,
    times: (n) => `${n} 次`,
    edit: '更正', noRecords: '无匹配记录', unknown: '未知', notCheckedIn: '未点收',
    unknownDue: '归期未知', checkedInByTeacher: '已由老师点收',
    last7Out: '近 7 天借出', last7In: '近 7 天点收',
    gTotal: '台账设备总数', gInStock: '当前在柜', gOut: '当前在外',
    gOverdue: '约定日已过', gRecords: '登记流水', gToday: '当日办理',
    gInStockSub: '按资产编号认实物可借', gRecordsSub: '累计签认登记',
    lgIn: '在柜', lgOut: '在外', lgOverdue: '逾期', lgReturned: '已点收',
    lgCheckouts: '借出登记', lgModels: '设备型号',
    gaugeOut: '在外率', gaugeIn: '在柜率', gaugeOnTime: '按期点收率',
    gaugeOutSub: '台在外', gaugeInSub: '台在柜', gaugeOnTimeSub: '笔按期点收',
    gaugeHint: '按期 = 点收不晚于约定日',
    masterTitle: '基础资料维护', masterTag: '新增设备与经手老师 · 即时生效',
    masterIntro: '设备台账与经手老师名录原先只能读取起始资料；在这里新增后，会立即出现在设备矩阵、快捷办理与 AI 整理核对草稿中，并写入审计日志。',
    btnAddDevice: '＋ 新增设备', masterAddDevice: '新增设备到设备矩阵',
    mModel: '型号 / 套件标识', mLocation: '归位位置',
    mAssetPh: '如：DK-09',
    mNamePh: '如：ESP32 开发板', mLocationPh: '如：A 柜 2 层',
    mSubmitDevice: '✓ 添加到设备矩阵', masterTeachers: '经手老师名录',
    mTeacherPh: '输入老师姓名', mSubmitTeacher: '＋ 添加老师',
    masterTeacherTip: '添加后可直接用于借出、点收签认与 AI 草稿核对；已有签认记录的老师不能移除。',
    masterRefData: '现有型号 / 归位位置参考',
    masterDeviceCount: (n) => `当前台账共 ${n} 台设备，最近新增：`,
    mDelete: '移除', mNoCustom: '暂无新增设备',
    profileTitle: '✎ 编辑名称与头像', profileNameLabel: '显示名称',
    profileNamePh: '输入实验室或终端名称', profileHint: '修改后立即显示在左上角，并随本地设置保存。',
    profileAvatarLabel: '选择头像', profileUpload: '🖼 上传自定义图片',
    profileReset: '↺ 恢复默认', profileSave: '✓ 保存资料', profileDefaultAvatar: '默认头像',
    profileFrameLabel: '头像框', dpToday: '今天', dpClear: '清空', dpClose: '关闭',
    profileSaved: '资料已保存', profileResetDone: '已恢复默认名称与头像',
    toastParseEmpty: '请先输入需要整理的话', toastConfirmAsset: '请先确认资产编号（按实物贴纸）',
    toastConfirmTeacher: '请填写经手老师', toastConfirmBorrower: '请填写借用人（化名）',
    toastCorrectionSaved: '更正已保存并写入审计日志',
    toastDeviceRemoved: '已移除设备：', toastTeacherRemoved: '已移除老师：',
    toastDeviceAdded: '已添加到设备矩阵：', toastTeacherAdded: '已添加经手老师：',
    toastCheckedOut: '借出', toastCheckedIn: '点收', toastSaved: '已登记：', toastSigned: '已签认：',
    toastBubbleOn: '气泡提示已开启，点我试试～',
    toastCursorOn: '已启用鼠标皮肤', toastCursorOff: '已关闭鼠标皮肤，恢复系统指针',
    toastCursorSwitched: '鼠标皮肤已切换：', toastSettingFailed: '设置失败：',
    toastSettingsReset: '已恢复默认设置', toastResetFailed: '恢复默认失败：',
    toastActionFailed: '操作失败：', toastBackCorner: '已回到右上角',
    toastSkinReset: '已恢复默认桌宠：DeepSeek大肥鱼', toastLoadFailed: '加载失败：',
    toastRequestFailed: (n) => `请求失败（${n}）`,
  },
  hant: {
    appTitle: '信通實訓室 · 設備借還助手', appTitleShort: '信通實訓室',
    appSubShort: '設備借還助手', brandSub: '設備借還助手 · V1.1R',
    brandEditTip: '點擊修改名稱與頭像', whaleTip: '左鍵互動 · 右鍵選單（更換桌寵 / 動作 / 大小 / 隱藏）',
    restoreTip: '顯示桌寵（Alt+W）', restoreBtn: '顯示桌寵',
    handoverAt: '接班時點', asOf: '核對基準', asOfHandover: '接班時點 2026-12-18',
    asOfToday: '今天', initializing: '初始化中',
    modelOnline: '課程大模型已接入', modelOffline: '離線替身 · 真實模型未驗證',
    navOverview: '數據總覽', navAi: 'AI 整理', navSettings: '系統設定',
    navMaster: '基礎資料維護', navFoot: '值班終端 · ONLINE', topSub: '即時設備借還狀態看板',
    dashDeviceState: '設備狀態統計', dashFlow: '借還流轉', dashRatio: '臺賬佔比',
    dashModelDist: '各型號設備分佈', dashHistory: '各型號借還次數', dashKeyMetrics: '關鍵指標',
    panelAi: '自然語言整理 · 老師核對', panelAiTag: '先整理 → 再核對 → 後辦理',
    aiLabel: '把同學的話或交班內容貼給助手', btnParse: '整理草稿', btnSample: '填入示例',
    aiHint: '整理只生成草稿，不會自動改賬', parsing: '整理中…',
    navAsk: 'AI 提問', panelAsk: 'AI 提問 · 設備歸還助手諮詢', panelAskTag: '依據即時臺賬與規則作答',
    askStatusOn: (m) => `已接入課程大模型${m ? ' · ' + m : ''}`,
    askStatusOff: '未接入 API · 請先設定 .env',
    askSetupTitle: '請接入 API 後再使用 AI 提問',
    askSetupDesc: 'AI 提問與專案根目錄的 .env 聯動：設定好課程大模型並重啟服務即可啟用；未設定時這裡只顯示接入提示，不會送出任何請求。',
    askSetupSteps: '在專案根目錄的 .env 中填入以下三項後重啟服務：',
    askSetupFoot: '也可以複製 .env.example 為 .env 再填寫；BASE_URL 只填到介面根路徑，不含 /chat/completions。',
    askWelcome: '你好！我可以回答設備借還助手裡的臺賬、借還記錄和辦理規則。點下面的範例問題，或直接輸入你想問的。',
    askChipsLabel: '可以試試這些問題：',
    askPlaceholder: '例如：現在有哪些設備在外沒還？',
    askSend: '提問', askClear: '清空對話', askSending: '正在思考…', askYou: '我', askBot: '助手',
    askEmpty: '請先輸入問題', askErrNoApi: '請接入 API：請先在 .env 中設定課程大模型',
    askErrModel: '模型呼叫失敗，請檢查 .env 設定或稍後重試：',
    askHint: '回答只依據目前臺賬與規則生成，不會修改任何記錄；辦理借還請到「快捷辦理」。',
    askTest: '測試連線', askTesting: '測試中…',
    askTestOk: (m, ms) => `連線正常 · ${m} · ${ms} ms`,
    askTestFail: '連線失敗，原因如下：',
    panelQuick: '快捷辦理', panelQuickTag: '單件簽認', tabCheckout: '借出登記', tabCheckin: '點收歸還',
    btnQuickSubmit: '確認交付並借出', btnQuickCheckin: '確認點收並歸還',
    panelDevices: '設備矩陣', panelRecords: '登記簿流水',
    legendIn: '在櫃', legendOut: '在外', legendOverdue: '逾期',
    stateAll: '全部狀態', stateOverdue: '已逾期', stateReturned: '已點收',
    thRef: '頁碼行號', thAsset: '資產編號', thDevice: '設備 / 型號', thBorrower: '借用人',
    thPurpose: '用途', thCheckoutAt: '借出簽認', thDue: '約定歸還', thCheckinAt: '點收簽認',
    thStatus: '狀態', thOp: '操作',
    quickStatusHeld: (a, b) => `${a} 由 ${b} 持有且尚未點收，不能再次借出`,
    quickStatusAvail: (a, loc) => `${a} 目前在櫃，可辦理借出（歸位：${loc}）`,
    quickStatusNone: (a) => `${a} 沒有未點收記錄，無需點收`,
    quickStatusOut: (a, b, ref, due) => `${a} 在外：${b} / ${ref} / 約定 ${due}`,
    labelBorrower: '借用人（化名）', labelDue: '約定歸還日', labelPurpose: '用途',
    labelTeacher: '經手老師', labelCheckinTeacher: '點收老師', labelCheckinAt: '點收時間',
    labelCheckoutAt: '借出簽認時間',
    aiInputPh: '例：黃博遠想借 ESP32，DK-06，串口聯調，下週一送回',
    borrowerPh: '如：林婉晴', purposePh: '如：串口調試',
    deviceFilterPh: '篩選編號 / 型號 / 借用人', recordQPh: '搜尋編號 / 借用人 / 用途 / 頁碼行號',
    draftOk: '依據充分 · 待老師核對', draftReview: '需核對補充 · 未改賬', draftFailed: '整理失敗 · 未改賬',
    sourceModel: '課程大模型', sourceStub: '離線替身',
    intentCheckout: '借出', intentCheckin: '點收歸還', intentQuery: '查詢', intentUnknown: '未識別',
    evidenceLabel: '原文依據：', candidatesLabel: '候選編號：', draftIntent: '辦理意圖',
    draftAsset: '資產編號（按實物貼紙）', draftSelect: '請選擇', draftConfirm: '核對無誤，確認辦理',
    draftClear: '清空草稿', detectedIntent: '識別意圖：',
    modalTitle: '設備詳情', btnClose: '關閉',
    kvAssetLoc: '資產編號 / 歸位位置', kvCurrentState: '當前狀態',
    kvCheckoutDue: '借出簽認 / 約定歸還', kvHistoryCount: '累計登記', entryUnit: '筆',
    editTitlePrefix: '核對更正', kvDevice: '設備', editBorrower: '借用人（化名）',
    editPurpose: '用途', editDue: '約定歸還日', editCheckoutAt: '借出簽認時間',
    editCheckinAt: '點收簽認時間（留空=未點收）', editCheckinTeacher: '點收老師',
    editSave: '儲存更正（留痕）', editCancel: '取消',
    compMenuHead: '桌寵 · 組件選單', menuPet: '🐾 更換桌寵', menuAction: '💫 桌寵動作', menuSize: '📐 顯示大小',
    actionPanelTitle: '選擇桌寵動作（按分類）', actionAuto: '自動表演', actionAutoShort: '自動',
    menuRandom: '🎲 隨機表演', menuFeed: '🍰 餵食桌寵', menuPetGallery: '🎭 動作圖鑑', menuAuto: '🔀 隨機自動播放', menuWorkLink: '💻 工作狀態聯動',
    actionCatAll: '全部', petGalleryPlay: '懸停播放', petGalleryNow: '目前',
    menuHide: '🙈 隱藏桌寵', menuCursor: '🖱️ 滑鼠皮膚',
    menuBubble: '💬 氣泡提示', menuReset: '↺ 恢復預設桌寵',
    menuSettings: '⚙️ 系統設定', pageMenuHead: '介面快捷選單', pageRefresh: '🔄 重新整理頁面',
    pageCompact: '▦ 緊湊版面', pageReducedMotion: '✨ 減少動效（護眼）',
    cursorGalleryBtn: '🔍 查看全部游標狀態', cursorGalleryTitle: '滑鼠皮膚 · 全部游標狀態',
    cursorGalleryHint: '目前皮膚的全部指標形態，均以完整角色等比例呈現，無裁切。',
    skinPanelTitle: '選擇桌寵（5 款）', sizePanelTitle: '選擇桌寵顯示大小',
    sizeSmall: '小', sizeMedium: '中', sizeLarge: '大',
    menuFixed: '📌 固定位置', menuResetPos: '↩ 回到右上角',
    settingsTitle: '⚙ 系統設定', setTheme: '外觀主題', setLang: '介面語言',
    setCursor: '滑鼠皮膚', setCursorSize: '游標大小', cursorPreview: '目前指標預覽', setPet: '桌寵',
    setCursorFx: '特效開關', optCursorFx: '按壓光效', optDragFx: '拖曳殘影',
    toastCursorFxOn: '已開啟按壓光效', toastCursorFxOff: '已關閉按壓光效',
    toastDragFxOn: '已開啟拖曳特效', toastDragFxOff: '已關閉拖曳特效',
    setCharSize: '桌寵大小', setExtra: '實用選項', setReset: '↺ 恢復預設設定',
    optAnimations: '角色動作特效', optCharAnim: '動態桌寵（幀動畫）', optCharAutoAction: '隨機自動播放', optPetWork: '工作狀態聯動', optBubble: '氣泡提示',
    optCursor: '滑鼠皮膚', optMovable: '可拖曳（預設開啟）', optCompact: '緊湊版面',
    optReducedMotion: '減少動效（護眼）',
    petPanelTitle: '選擇桌寵（5 款）', petGalleryTitle: '桌寵 · 動作圖鑑',
    petGalleryBtn: '🎭 檢視全部動作', petGalleryLabel: '動作圖鑑',
    petGalleryHint: '按分類檢視全部動作；滑鼠懸停播放預覽，點擊即讓桌寵當場表演。',
    petGalleryEmpty: '此分類暫無動作',
    petRuleTitle: '動作規則', petRule: '預設開啟「隨機自動播放」：一開始就從待機動作裡隨機挑選，之後每隔 8–18 秒在待機、玩耍、小動作、移動、點擊回應、換裝、轉向之間隨機切換；單擊 = 點擊回應中隨機一種，拖曳 = 拖曳動作，工作忙碌 = 工作狀態動作；懸停會打招呼，右鍵可餵食；同分類內洗牌抽取，每個動作都會輪到。',
    toastPetSwitched: '已切換桌寵：', toastPetAction: '正在表演：', toastPetDefault: '已恢復預設桌寵',
    langZh: '簡體中文', langHant: '繁體中文', langEn: 'English',
    kpiTotal: '臺賬設備總數', kpiTotalSub: '按資產編號認實物',
    kpiOut: '目前在外（未點收）', kpiOutSub: '未收回不可再借',
    kpiOverdue: '約定日已過', kpiOverdueSub: '到期不等於已歸還', kpiToday: '當日辦理筆數',
    todaySub: (a, b) => `借出 ${a} · 點收 ${b}`,
    times: (n) => `${n} 次`,
    edit: '更正', noRecords: '無匹配記錄', unknown: '未知', notCheckedIn: '未點收',
    unknownDue: '歸期未知', checkedInByTeacher: '已由老師點收',
    last7Out: '近 7 天借出', last7In: '近 7 天點收',
    gTotal: '臺賬設備總數', gInStock: '目前在櫃', gOut: '目前在外',
    gOverdue: '約定日已過', gRecords: '登記流水', gToday: '當日辦理',
    gInStockSub: '按資產編號認實物可借', gRecordsSub: '累計簽認登記',
    lgIn: '在櫃', lgOut: '在外', lgOverdue: '逾期', lgReturned: '已點收',
    lgCheckouts: '借出登記', lgModels: '設備型號',
    gaugeOut: '在外率', gaugeIn: '在櫃率', gaugeOnTime: '按期點收率',
    gaugeOutSub: '臺在外', gaugeInSub: '臺在櫃', gaugeOnTimeSub: '筆按期點收',
    gaugeHint: '按期 = 點收不晚於約定日',
    masterTitle: '基礎資料維護', masterTag: '新增設備與經手老師 · 即時生效',
    masterIntro: '設備臺賬與經手老師名錄原先只能讀取起始資料；在這裡新增後，會立即出現在設備矩陣、快捷辦理與 AI 整理核對草稿中，並寫入審計日誌。',
    btnAddDevice: '＋ 新增設備', masterAddDevice: '新增設備到設備矩陣',
    mModel: '型號 / 套件標識', mLocation: '歸位位置',
    mAssetPh: '如：DK-09',
    mNamePh: '如：ESP32 開發板', mLocationPh: '如：A 櫃 2 層',
    mSubmitDevice: '✓ 新增到設備矩陣', masterTeachers: '經手老師名錄',
    mTeacherPh: '輸入老師姓名', mSubmitTeacher: '＋ 新增老師',
    masterTeacherTip: '新增後可直接用於借出、點收簽認與 AI 草稿核對；已有簽認記錄的老師不能移除。',
    masterRefData: '現有型號 / 歸位位置參考',
    masterDeviceCount: (n) => `當前臺賬共 ${n} 臺設備，最近新增：`,
    mDelete: '移除', mNoCustom: '暫無新增設備',
    profileTitle: '✎ 編輯名稱與頭像', profileNameLabel: '顯示名稱',
    profileNamePh: '輸入實驗室或終端名稱', profileHint: '修改後立即顯示在左上角，並隨本地設定儲存。',
    profileAvatarLabel: '選擇頭像', profileUpload: '🖼 上傳自訂圖片',
    profileReset: '↺ 恢復預設', profileSave: '✓ 儲存資料', profileDefaultAvatar: '預設頭像',
    profileFrameLabel: '頭像框', dpToday: '今天', dpClear: '清除', dpClose: '關閉',
    profileSaved: '資料已儲存', profileResetDone: '已恢復預設名稱與頭像',
    toastParseEmpty: '請先輸入需要整理的話', toastConfirmAsset: '請先確認資產編號（按實物貼紙）',
    toastConfirmTeacher: '請填寫經手老師', toastConfirmBorrower: '請填寫借用人（化名）',
    toastCorrectionSaved: '更正已儲存並寫入審計日誌',
    toastDeviceRemoved: '已移除設備：', toastTeacherRemoved: '已移除老師：',
    toastDeviceAdded: '已新增到設備矩陣：', toastTeacherAdded: '已新增經手老師：',
    toastCheckedOut: '借出', toastCheckedIn: '點收', toastSaved: '已登記：', toastSigned: '已簽認：',
    toastBubbleOn: '氣泡提示已開啟，點我試試～',
    toastCursorOn: '已啟用滑鼠皮膚', toastCursorOff: '已關閉滑鼠皮膚，恢復系統游標',
    toastCursorSwitched: '滑鼠皮膚已切換：', toastSettingFailed: '設定失敗：',
    toastSettingsReset: '已恢復預設設定', toastResetFailed: '恢復預設失敗：',
    toastActionFailed: '操作失敗：', toastBackCorner: '已回到右上角',
    toastSkinReset: '已恢復預設桌寵：DeepSeek大肥魚', toastLoadFailed: '載入失敗：',
    toastRequestFailed: (n) => `請求失敗（${n}）`,
  },
  en: {
    appTitle: 'Lab Equipment Checkout Assistant', appTitleShort: 'XT Lab',
    appSubShort: 'Equipment Checkout Assistant', brandSub: 'Equipment Assistant · V1.1R',
    brandEditTip: 'Click to edit name and avatar',
    whaleTip: 'Left-click to interact · Right-click for pet / actions / size / hide',
    restoreTip: 'Show pet (Alt+W)', restoreBtn: 'Show Pet',
    handoverAt: 'Handover', asOf: 'As of', asOfHandover: 'Handover 2026-12-18',
    asOfToday: 'Today', initializing: 'Loading…',
    modelOnline: 'Course LLM connected', modelOffline: 'Offline stub · model unverified',
    navOverview: 'Dashboard', navAi: 'AI Draft', navSettings: 'Settings',
    navMaster: 'Master Data', navFoot: 'DUTY TERMINAL · ONLINE', topSub: 'Live equipment checkout board',
    dashDeviceState: 'Device Status', dashFlow: 'Checkout Flow', dashRatio: 'Ledger Ratio',
    dashModelDist: 'Devices by Model', dashHistory: 'Transactions by Model', dashKeyMetrics: 'Key Metrics',
    panelAi: 'Natural Language Draft · Teacher Review', panelAiTag: 'Draft → Review → Confirm',
    aiLabel: 'Paste a student message or handover note', btnParse: 'Parse Draft', btnSample: 'Sample',
    aiHint: 'Parsing only creates a draft; no ledger changes', parsing: 'Parsing…',
    navAsk: 'AI Ask', panelAsk: 'AI Ask · Equipment Assistant Q&A', panelAskTag: 'Answers from live data and rules',
    askStatusOn: (m) => `Course LLM connected${m ? ' · ' + m : ''}`,
    askStatusOff: 'API not connected · configure .env first',
    askSetupTitle: 'Please connect an API before asking',
    askSetupDesc: 'AI Ask is linked to the .env in the project root: fill in the course LLM settings and restart the server to enable it. Until then this notice is shown and no request is sent.',
    askSetupSteps: 'Fill these three keys in .env at the project root, then restart:',
    askSetupFoot: 'You can also copy .env.example to .env and edit it; BASE_URL should stop at the API root (no /chat/completions).',
    askWelcome: 'Hi! I can answer questions about the device ledger, checkout records and handling rules. Tap a sample question below or type your own.',
    askChipsLabel: 'Try asking:',
    askPlaceholder: 'e.g. Which devices are currently out?',
    askSend: 'Ask', askClear: 'Clear chat', askSending: 'Thinking…', askYou: 'You', askBot: 'Assistant',
    askEmpty: 'Please enter a question first', askErrNoApi: 'Please connect an API: configure the course LLM in .env first',
    askErrModel: 'Model call failed, please check .env or try again later: ',
    askHint: 'Answers are grounded in the current ledger and rules and never change any record; use Quick Action to check devices in or out.',
    askTest: 'Test connection', askTesting: 'Testing…',
    askTestOk: (m, ms) => `Connection OK · ${m} · ${ms} ms`,
    askTestFail: 'Connection failed: ',
    panelQuick: 'Quick Action', panelQuickTag: 'Per-item sign-off', tabCheckout: 'Check Out', tabCheckin: 'Check In',
    btnQuickSubmit: 'Confirm Checkout', btnQuickCheckin: 'Confirm Check-in',
    panelDevices: 'Device Matrix', panelRecords: 'Ledger Records',
    legendIn: 'In Cabinet', legendOut: 'Checked Out', legendOverdue: 'Overdue',
    stateAll: 'All Status', stateOverdue: 'Overdue', stateReturned: 'Returned',
    thRef: 'Page / Line', thAsset: 'Asset ID', thDevice: 'Device / Model', thBorrower: 'Borrower',
    thPurpose: 'Purpose', thCheckoutAt: 'Checkout', thDue: 'Due Date', thCheckinAt: 'Check-in',
    thStatus: 'Status', thOp: 'Action',
    quickStatusHeld: (a, b) => `${a} is held by ${b} and not checked in; cannot check out again`,
    quickStatusAvail: (a, loc) => `${a} is in cabinet and ready to check out (home: ${loc})`,
    quickStatusNone: (a) => `${a} has no open record; no check-in needed`,
    quickStatusOut: (a, b, ref, due) => `${a} is out: ${b} / ${ref} / due ${due}`,
    labelBorrower: 'Borrower (alias)', labelDue: 'Due Date', labelPurpose: 'Purpose',
    labelTeacher: 'Handling Teacher', labelCheckinTeacher: 'Check-in Teacher', labelCheckinAt: 'Check-in Time',
    labelCheckoutAt: 'Checkout Time',
    aiInputPh: 'e.g. Borrower wants ESP32 DK-06, serial test, returns Monday',
    borrowerPh: 'e.g. Lin Wanqing', purposePh: 'e.g. Serial debugging',
    deviceFilterPh: 'Filter ID / model / borrower', recordQPh: 'Search ID / borrower / purpose / ref',
    draftOk: 'Sufficient evidence · awaiting teacher review', draftReview: 'Needs review · no ledger change',
    draftFailed: 'Parse failed · no ledger change', sourceModel: 'Course LLM', sourceStub: 'Offline stub',
    intentCheckout: 'Check out', intentCheckin: 'Check in', intentQuery: 'Query', intentUnknown: 'Unknown',
    evidenceLabel: 'Verbatim evidence: ', candidatesLabel: 'Candidates: ', draftIntent: 'Intent',
    draftAsset: 'Asset ID (verify physical tag)', draftSelect: 'Please select',
    draftConfirm: 'Verified, confirm action', draftClear: 'Clear draft', detectedIntent: 'Detected intent: ',
    modalTitle: 'Device Details', btnClose: 'Close',
    kvAssetLoc: 'Asset ID / Home Location', kvCurrentState: 'Current Status',
    kvCheckoutDue: 'Checkout / Due Date', kvHistoryCount: 'Total Entries', entryUnit: 'entries',
    editTitlePrefix: 'Review & Correct', kvDevice: 'Device', editBorrower: 'Borrower (alias)',
    editPurpose: 'Purpose', editDue: 'Due Date', editCheckoutAt: 'Checkout Time',
    editCheckinAt: 'Check-in Time (blank = not checked in)', editCheckinTeacher: 'Check-in Teacher',
    editSave: 'Save Correction (audited)', editCancel: 'Cancel',
    compMenuHead: 'Pet · Context Menu', menuPet: '🐾 Change pet', menuAction: '💫 Actions', menuSize: '📐 Size',
    actionPanelTitle: 'Pet actions (by category)', actionAuto: 'Auto-play', actionAutoShort: 'Auto',
    menuRandom: '🎲 Random action', menuFeed: '🍰 Feed pet', menuPetGallery: '🎭 Action gallery', menuAuto: '🔀 Random auto-play', menuWorkLink: '💻 Work-state link',
    actionCatAll: 'All', petGalleryPlay: 'Hover to preview', petGalleryNow: 'Now',
    menuHide: '🙈 Hide pet', menuCursor: '🖱️ Cursor Skin',
    menuBubble: '💬 Speech Bubble', menuReset: '↺ Reset Pet',
    menuSettings: '⚙️ Settings', pageMenuHead: 'Page Context Menu', pageRefresh: '🔄 Reload Page',
    pageCompact: '▦ Compact layout', pageReducedMotion: '✨ Reduce motion',
    cursorGalleryBtn: '🔍 View All Cursor States', cursorGalleryTitle: 'Cursor Skin · All States',
    cursorGalleryHint: 'All pointer states of the selected skin, shown complete with no cropping.',
    skinPanelTitle: 'Choose a Pet (5)', sizePanelTitle: 'Pet Size',
    sizeSmall: 'Small', sizeMedium: 'Medium', sizeLarge: 'Large',
    menuFixed: '📌 Pin Position', menuResetPos: '↩ Back to Corner',
    settingsTitle: '⚙ Settings', setTheme: 'Theme', setLang: 'Language',
    setCursor: 'Cursor Skin', setCursorSize: 'Cursor Size', cursorPreview: 'Live Cursor Preview', setPet: 'Desktop Pet',
    setCursorFx: 'Effects', optCursorFx: 'Press glow', optDragFx: 'Drag trail',
    toastCursorFxOn: 'Press glow enabled', toastCursorFxOff: 'Press glow disabled',
    toastDragFxOn: 'Drag trail enabled', toastDragFxOff: 'Drag trail disabled',
    setCharSize: 'Pet size', setExtra: 'More Options', setReset: '↺ Restore Defaults',
    optAnimations: 'Character animations', optCharAnim: 'Animated pet (frame video)', optCharAutoAction: 'Random auto-play', optPetWork: 'Work-state link', optBubble: 'Speech bubble',
    optCursor: 'Custom cursor', optMovable: 'Movable (on by default)', optCompact: 'Compact layout',
    optReducedMotion: 'Reduce motion',
    petPanelTitle: 'Choose a Pet (5)', petGalleryTitle: 'Desktop Pet · Action Gallery',
    petGalleryBtn: '🎭 View all actions', petGalleryLabel: 'Action gallery',
    petGalleryHint: 'All actions by category. Hover a card to preview, click to make the pet perform it.',
    petGalleryEmpty: 'No actions in this category',
    petRuleTitle: 'Action rules', petRule: 'Random auto-play is on by default: starts with a random idle action, then switches every 8–18s across idle, play, little moves, move, click reply, outfit and turn. Click = a random click reply, drag = drag action, busy app = work actions; hover to say hi, right-click to feed. A shuffle bag inside each category makes sure every action gets its turn.',
    toastPetSwitched: 'Pet switched: ', toastPetAction: 'Now playing: ', toastPetDefault: 'Default pet restored',
    langZh: 'Simplified Chinese', langHant: 'Traditional Chinese', langEn: 'English',
    kpiTotal: 'Total Devices', kpiTotalSub: 'Identify by asset tag',
    kpiOut: 'Checked Out (Unreturned)', kpiOutSub: 'Cannot re-lend before check-in',
    kpiOverdue: 'Past Due', kpiOverdueSub: 'Due date ≠ returned', kpiToday: "Today's Transactions",
    todaySub: (a, b) => `Out ${a} · In ${b}`,
    times: (n) => `${n}×`,
    edit: 'Edit', noRecords: 'No matching records', unknown: 'Unknown', notCheckedIn: 'Not checked in',
    unknownDue: 'No due date', checkedInByTeacher: 'Checked in by teacher',
    last7Out: 'Last 7d checkouts', last7In: 'Last 7d check-ins',
    gTotal: 'Total Devices', gInStock: 'In Cabinet', gOut: 'Checked Out',
    gOverdue: 'Past Due', gRecords: 'Ledger Records', gToday: "Today's Actions",
    gInStockSub: 'Identified by asset tag', gRecordsSub: 'Signed ledger entries',
    lgIn: 'In Cabinet', lgOut: 'Checked Out', lgOverdue: 'Overdue', lgReturned: 'Returned',
    lgCheckouts: 'Checkouts', lgModels: 'Models',
    gaugeOut: 'Checked Out Rate', gaugeIn: 'In Cabinet Rate', gaugeOnTime: 'On-time Return Rate',
    gaugeOutSub: 'units out', gaugeInSub: 'units in', gaugeOnTimeSub: 'on-time returns',
    gaugeHint: 'On-time = check-in not later than due date',
    masterTitle: 'Master Data Maintenance', masterTag: 'Add devices & teachers · instant',
    masterIntro: 'The device inventory and teacher list were read-only at startup. Items added here appear immediately in the Device Matrix, Quick Action and AI draft review, and are recorded in the audit log.',
    btnAddDevice: '＋ Add Device', masterAddDevice: 'Add a Device to the Matrix',
    mModel: 'Model / Kit ID', mLocation: 'Home Location',
    mAssetPh: 'e.g. DK-09',
    mNamePh: 'e.g. ESP32 Dev Board', mLocationPh: 'e.g. Cabinet A, Shelf 2',
    mSubmitDevice: '✓ Add to Device Matrix', masterTeachers: 'Handling Teachers',
    mTeacherPh: 'Teacher name', mSubmitTeacher: '＋ Add Teacher',
    masterTeacherTip: 'New teachers are available for checkout, check-in and AI draft review. Teachers with signed records cannot be removed.',
    masterRefData: 'Existing Models / Locations',
    masterDeviceCount: (n) => `${n} devices in inventory, recently added:`,
    mDelete: 'Remove', mNoCustom: 'No newly added devices',
    profileTitle: '✎ Edit Name & Avatar', profileNameLabel: 'Display Name',
    profileNamePh: 'Enter lab or terminal name', profileHint: 'Changes appear in the top-left corner immediately and are saved locally.',
    profileAvatarLabel: 'Choose Avatar', profileUpload: '🖼 Upload custom image',
    profileReset: '↺ Restore default', profileSave: '✓ Save Profile', profileDefaultAvatar: 'Default avatar',
    profileFrameLabel: 'Avatar frame', dpToday: 'Today', dpClear: 'Clear', dpClose: 'Close',
    profileSaved: 'Profile saved', profileResetDone: 'Default name and avatar restored',
    toastParseEmpty: 'Please paste a message first', toastConfirmAsset: 'Please confirm the asset ID first',
    toastConfirmTeacher: 'Please select the handling teacher', toastConfirmBorrower: 'Please enter the borrower alias',
    toastCorrectionSaved: 'Correction saved to audit log',
    toastDeviceRemoved: 'Device removed: ', toastTeacherRemoved: 'Teacher removed: ',
    toastDeviceAdded: 'Added to device matrix: ', toastTeacherAdded: 'Teacher added: ',
    toastCheckedOut: 'Checkout', toastCheckedIn: 'Check-in', toastSaved: ' saved: ', toastSigned: ' confirmed: ',
    toastBubbleOn: 'Speech bubble is on — click me!',
    toastCursorOn: 'Cursor skin enabled', toastCursorOff: 'Cursor skin off, using system cursor',
    toastCursorSwitched: 'Cursor skin switched: ', toastSettingFailed: 'Setting failed: ',
    toastSettingsReset: 'Settings restored to defaults', toastResetFailed: 'Restore failed: ',
    toastActionFailed: 'Action failed: ', toastBackCorner: 'Back to the corner',
    toastSkinReset: 'Default pet restored: DeepSeek Big Fish', toastLoadFailed: 'Load failed: ',
    toastRequestFailed: (n) => `Request failed (${n})`,
  },
};

/* 服务端中文提示的界面语言映射（业务台账原文不翻译） */
const SERVER_TEXT = {
  zh: {},
  hant: [
    ['离线替身整理完成，请老师核对后办理（真实课程模型尚未验证）。', '離線替身整理完成，請老師核對後辦理（真實課程模型尚未驗證）。'],
    ['离线替身整理结果需要核对或依据不足，未做任何账目变更（真实课程模型尚未验证）。', '離線替身整理結果需要核對或依據不足，未做任何賬目變更（真實課程模型尚未驗證）。'],
    ['整理完成，请老师核对后办理。', '整理完成，請老師核對後辦理。'],
    ['整理结果需要老师核对补充，未做任何账目变更。', '整理結果需要老師核對補充，未做任何賬目變更。'],
    ['整理依据不足或输出不可信，未做任何账目变更。', '整理依據不足或輸出不可信，未做任何賬目變更。'],
    ['课程大模型', '課程大模型'], ['离线替身', '離線替身'], ['真实课程模型尚未验证', '真實課程模型尚未驗證'],
    ['请老师核对后办理', '請老師核對後辦理'], ['请核对', '請核對'],
    ['整理完成', '整理完成'], ['未做任何账目变更', '未做任何賬目變更'],
    ['资产编号', '資產編號'], ['不在台账中', '不在臺賬中'], ['不在设备台账中', '不在設備臺賬中'],
    ['缺少完整资产编号', '缺少完整資產編號'], ['缺少借用人', '缺少借用人'],
    ['未识别办理意图', '未識別辦理意圖'], ['不能凭型号推断具体编号', '不能憑型號推斷具體編號'],
    ['候选：', '候選：'], ['不能据此改账', '不能據此改賬'], ['需老师按实物贴纸确认', '需老師按實物貼紙確認'],
    ['归还需核对贴纸', '歸還需核對貼紙'], ['不能凭口头声明点收', '不能憑口頭聲明點收'],
    ['请核对实物贴纸', '請核對實物貼紙'], ['格式无效', '格式無效'], ['已清空待核对', '已清空待核對'],
    ['出现多个姓名候选', '出現多個姓名候選'], ['请核对', '請核對'],
    ['尚未点收，不能再次借出', '尚未點收，不能再次借出'],
    ['当前没有未点收的借用记录，无需点收', '目前沒有未點收的借用記錄，無需點收'],
    ['请填写经手老师，签认才能留痕', '請填寫經手老師，簽認才能留痕'],
    ['请先确定资产编号（按实物贴纸，不按型号）', '請先確定資產編號（按實物貼紙，不按型號）'],
  ],
  en: [
    ['离线替身整理完成，请老师核对后办理（真实课程模型尚未验证）。', 'Offline stub parsed the draft. Teacher review required before action (course LLM not verified).'],
    ['离线替身整理结果需要核对或依据不足，未做任何账目变更（真实课程模型尚未验证）。', 'Offline stub needs review or lacks evidence. No ledger changes (course LLM not verified).'],
    ['整理完成，请老师核对后办理。', 'Draft ready. Teacher review required before action.'],
    ['整理结果需要老师核对补充，未做任何账目变更。', 'This draft needs teacher review. No ledger changes made.'],
    ['整理依据不足或输出不可信，未做任何账目变更。', 'Insufficient evidence or untrustworthy output. No ledger changes made.'],
    ['这是群聊线索或意向询问，不构成实际交付/点收事实，不能据此改账', 'This is a chat clue or inquiry, not proof of an actual handover or return; the ledger was not changed.'],
    ['缺少完整资产编号：同型号有多台，不能凭型号或位置推断', 'Missing full asset ID: multiple units share a model; do not infer from model or location'],
    ['缺少完整资产编号：归还同样要对贴纸，不能凭口头或群聊声明点收', 'Missing full asset ID: returns also require the physical tag, not a verbal or chat claim'],
    ['缺少完整资产编号，需老师按实物贴纸确认', 'Missing full asset ID; teacher must confirm the physical tag'],
    ['缺少完整资产编号，归还需核对贴纸，不能凭口头声明点收', 'Missing full asset ID; returns require checking the tag, not a verbal claim'],
    ['缺少完整资产编号', 'Missing full asset ID'],
    ['缺少借用人（化名）', 'Missing borrower alias'],
    ['未能识别办理意图，请改用快捷办理或补充说明', 'Action intent not recognized; use Quick Action or add details'],
    ['未识别办理意图，请补充说明或用快捷办理', 'Action intent not recognized; add details or use Quick Action'],
    ['只提到型号（', 'Only the model was mentioned ('],
    ['），同型号有多台，不能凭型号推断具体编号；', '): multiple units share this model; cannot infer a specific asset ID;'],
    ['候选：', 'Candidates: '],
    ['原话包含多个资产编号：', 'Multiple asset IDs found in the message: '],
    ['，请确认办理哪一台', '; confirm which unit to process'],
    ['不在台账中', 'is not in the inventory'],
    ['资产编号 ', 'Asset ID '],
    ['格式无效，已清空待核对', 'is invalid and has been cleared for review'],
    ['约定归还日 ', 'Due date '],
    ['格式应为 YYYY-MM-DD HH:MM', 'must use YYYY-MM-DD HH:MM format'],
    ['格式应为 YYYY-MM-DD', 'must use YYYY-MM-DD format'],
    ['不是有效日期时间', 'is not a valid date/time'],
    ['不是有效日期', 'is not a valid date'],
    ['请填写经手老师，签认才能留痕', 'Select a handling teacher so the sign-off is audited'],
    ['请先确定资产编号（按实物贴纸，不按型号）', 'Confirm the asset ID from the physical tag, not the model'],
    ['请填写借用人（化名）', 'Enter the borrower alias'],
    ['尚未点收，不能再次借出', 'is not checked in yet and cannot be lent again'],
    ['不在设备台账中', 'is not in the device inventory'],
    ['当前没有未点收的借用记录，无需点收', 'has no open checkout record; no check-in needed'],
    ['点收时间不能早于借出时间', 'Check-in time cannot be earlier than checkout time'],
    ['借用人不能为空', 'Borrower cannot be empty'],
    ['未找到该笔登记', 'Record not found'],
    ['未找到该设备', 'Device not found'],
    ['不允许更正字段：', 'Fields not allowed to edit: '],
    ['不允许修改字段：', 'Fields not allowed to modify: '],
    ['更正后会造成同一设备重复在外，请检查点收状态', 'This correction would leave the same device checked out twice; check the check-in status'],
    ['请填写老师姓名', 'Enter the teacher name'],
    ['老师姓名不能超过 30 个字', 'Teacher name must be 30 characters or fewer'],
    ['已在名录中', 'is already in the teacher list'],
    ['老师不在名录中', 'Teacher not found in the list'],
    ['已有 ', 'has '],
    [' 笔签认记录，不能删除', ' signed records and cannot be removed'],
    [' 笔登记记录，不能删除', ' ledger records and cannot be removed'],
    ['资产编号需为 2–20 位字母、数字、短横线或下划线', 'Asset ID must be 2–20 letters, digits, hyphens or underscores'],
    ['请填写设备名称（不超过 40 字）', 'Enter a device name (max 40 characters)'],
    ['请填写型号或套件标识（不超过 40 字）', 'Enter a model or kit ID (max 40 characters)'],
    ['请填写归位位置（不超过 40 字）', 'Enter a home location (max 40 characters)'],
    ['已在设备台账中', 'is already in the device inventory'],
    ['没有需要修改的内容', 'Nothing to update'],
    ['不能为空且不超过 40 字', 'cannot be empty and must be 40 characters or fewer'],
    ['值班资料中的设备台账.csv 或 借用登记簿.csv 缺失', 'Missing device inventory CSV or ledger CSV in duty data'],
    ['请求体过大', 'Request body too large'],
    ['请求体不是合法 JSON', 'Request body is not valid JSON'],
    ['请求体应为 JSON 对象', 'Request body must be a JSON object'],
    ['禁止访问该路径', 'Access to this path is forbidden'],
    ['文件不存在', 'File not found'],
    ['登记编号无效', 'Invalid record ID'],
    ['接口不存在', 'Endpoint not found'],
    ['服务内部错误：', 'Internal server error: '],
  ],
};
const ERR_TEXT = {
  zh: {},
  hant: {
    missing_asset: '請先確定資產編號（按實物貼紙，不按型號）',
    missing_borrower: '請填寫借用人（化名）',
    missing_teacher: '請填寫經手老師，簽認才能留痕',
    unknown_asset: '資產編號不在設備臺賬中',
    already_out: '該設備尚未點收，不能再次借出',
    not_out: '該設備目前沒有未點收的借用記錄，無需點收',
    bad_datetime: '時間格式不正確',
    bad_date: '日期格式不正確',
    bad_field: '欄位內容不合法',
    conflict: '更正後會造成同一設備重複在外，請檢查點收狀態',
    not_found: '未找到對應記錄',
    teacher_exists: '該老師已在名錄中',
    teacher_in_use: '該老師已有簽認記錄，不能移除',
    device_exists: '該資產編號已在設備臺賬中',
    device_in_use: '該設備已有登記記錄，不能移除',
  },
  en: {
    missing_asset: 'Confirm the asset ID from the physical tag, not the model',
    missing_borrower: 'Enter the borrower alias',
    missing_teacher: 'Select a handling teacher so the sign-off is audited',
    unknown_asset: 'Asset ID is not in the device inventory',
    already_out: 'Device is not checked in yet and cannot be lent again',
    not_out: 'Device has no open checkout record; no check-in needed',
    bad_datetime: 'Invalid date/time format',
    bad_date: 'Invalid date format',
    bad_field: 'Invalid field value',
    conflict: 'Correction would leave the same device checked out twice',
    not_found: 'Record not found',
    teacher_exists: 'Teacher is already in the list',
    teacher_in_use: 'Teacher has signed records and cannot be removed',
    device_exists: 'Asset ID is already in the device inventory',
    device_in_use: 'Device has ledger records and cannot be removed',
    bad_json: 'Request body is not valid JSON',
    too_large: 'Request body too large',
    forbidden: 'Access forbidden',
    bad_id: 'Invalid record ID',
  },
};
const SERVER_TEXT_RULES = {};
function localizeServerText(s) {
  if (typeof s !== 'string') return s;
  if (CUR_LANG === 'zh') return s;
  if (!SERVER_TEXT_RULES[CUR_LANG]) {
    // 长词条优先，避免短词先替换导致整句匹配不到
    SERVER_TEXT_RULES[CUR_LANG] = (SERVER_TEXT[CUR_LANG] || []).slice().sort((a, b) => b[0].length - a[0].length);
  }
  let out = s;
  for (const [from, to] of SERVER_TEXT_RULES[CUR_LANG]) {
    if (out.includes(from)) out = out.split(from).join(to);
  }
  return out;
}

/* 台账基础字段（设备类别 / 归位位置 / 用途）的显示语言映射，只影响展示，不改动数据库原文 */
const DATA_DICT = {
  hant: [
    ['开发板', '開發板'], ['数字万用表', '數位萬用表'], ['人形机器人', '人形機器人'],
    ['模块化机器人', '模組化機器人'], ['温湿度传感器', '溫濕度感測器'],
    ['超声波传感器', '超音波感測器'], ['光敏传感器', '光感測器'], ['模块', '模組'],
    ['嵌入式区', '嵌入式區'], ['测量区', '測量區'], ['机器人区', '機器人區'], ['传感器区', '感測器區'],
    ['串口调试', '串口調試'], ['环境采样', '環境採樣'], ['巡线调参', '巡線調參'],
    ['量供电电压', '量供電電壓'], ['倒车提醒', '倒車提醒'], ['动作编排', '動作編排'],
    ['蓝牙控制', '藍牙控制'], ['舞蹈联调', '舞蹈聯調'], ['亮度触发', '亮度觸發'],
    ['配网', '配網'], ['距离标定', '距離標定'], ['温室记录', '溫室記錄'],
    ['电池电压实测', '電池電壓實測'], ['机柜测温', '機櫃測溫'], ['迎宾演示', '迎賓演示'],
    ['搬运演示', '搬運演示'], ['语音唤醒', '語音喚醒'], ['姿态模仿', '姿態模仿'],
    ['自动夜灯', '自動夜燈'], ['查排线通断', '查排線通斷'], ['避障调试', '避障調試'],
    ['小车避障', '小車避障'], ['采光对比', '採光對比'], ['定时采样', '定時採樣'],
    ['手势控制', '手勢控制'], ['迎宾动作联调', '迎賓動作聯調'], ['迎宾动作', '迎賓動作'],
  ],
  en: [
    ['开发板', 'Dev Board'], ['数字万用表', 'Digital Multimeter'], ['人形机器人', 'Humanoid Robot'],
    ['模块化机器人', 'Modular Robot'], ['温湿度传感器', 'Temp/Humidity Sensor'],
    ['超声波传感器', 'Ultrasonic Sensor'], ['光敏传感器', 'Light Sensor'], ['模块', 'Module'],
    ['嵌入式区', 'Embedded Zone'], ['测量区', 'Measurement Zone'],
    ['机器人区', 'Robot Zone'], ['传感器区', 'Sensor Zone'],
    ['串口调试', 'Serial debugging'], ['环境采样', 'Environment sampling'],
    ['巡线调参', 'Line-following tuning'], ['量供电电压', 'Supply voltage check'],
    ['倒车提醒', 'Reverse alert'], ['动作编排', 'Motion choreography'],
    ['蓝牙控制', 'Bluetooth control'], ['舞蹈联调', 'Dance integration'],
    ['亮度触发', 'Brightness trigger'], ['Wi-Fi配网', 'Wi-Fi provisioning'],
    ['距离标定', 'Distance calibration'], ['温室记录', 'Greenhouse logging'],
    ['电池电压实测', 'Battery voltage test'], ['机柜测温', 'Cabinet temperature check'],
    ['迎宾动作联调', 'Reception motion integration'], ['迎宾演示', 'Reception demo'],
    ['迎宾动作', 'Reception motion'], ['搬运演示', 'Handling demo'],
    ['语音唤醒', 'Voice wake-up'], ['姿态模仿', 'Pose imitation'],
    ['自动夜灯', 'Auto night light'], ['查排线通断', 'Cable continuity check'],
    ['避障调试', 'Obstacle avoidance test'], ['小车避障', 'Car obstacle avoidance'],
    ['采光对比', 'Light exposure comparison'], ['定时采样', 'Scheduled sampling'],
    ['手势控制', 'Gesture control'],
  ],
};
/* 角色与光标皮肤名称的显示映射 */
const NAME_DICT = {
  hant: [
    ['大肥鱼', '大肥魚'], ['芙宁娜', '芙寧娜'], ['未来初音', '未來初音'], ['呆呆鲨', '呆呆鯊'],
    ['双子', '雙子'], ['克洛德', '克洛德'], ['小吉', '小吉'], ['洛可', '洛可'],
    ['智谱', '智譜'], ['月见', '月見'], ['海螺', '海螺'], ['千问', '千問'],
    ['小鸟游六花', '小鳥遊六花'], ['初音未来', '初音未來'], ['芙莉莲', '芙莉蓮'],
    ['流萤', '流螢'], ['赛马娘', '賽馬娘'], ['爱莉希雅', '愛莉希雅'],
  ],
  en: [
    ['DeepSeek / 大肥鱼', 'DeepSeek / Fat Whale'], ['Gemini / 双子', 'Gemini / Twins'],
    ['Claude / 克洛德', 'Claude / Claude'], ['GPT / 小吉', 'GPT / Xiao Ji'],
    ['Grok / 洛可', 'Grok / Loco'], ['GLM / 智谱', 'GLM / Zhipu'],
    ['Kimi / 月见', 'Kimi / Tsukimi'], ['MiniMax / 海螺', 'MiniMax / Conch'],
    ['Qwen / 千问', 'Qwen / Tongyi'],
    ['大肥鱼', 'Fat Whale'], ['坤坤', 'Kunkun'], ['芙宁娜', 'Furina'],
    ['胡桃', 'Hu Tao'], ['未来初音', 'Hatsune Miku'], ['呆呆鲨', 'Silly Shark'],
    ['柴郡', 'Cheshire'], ['小吉', 'Xiao Ji'], ['悟空', 'Wukong'],
    ['小鸟游六花', 'Rikka Takanashi'], ['初音未来', 'Hatsune Miku'],
    ['洛天依', 'Luo Tianyi'], ['芙莉莲', 'Frieren'], ['流萤', 'Firefly'],
    ['赛马娘', 'Umamusume'], ['爱莉希雅', 'Elysia'],
  ],
};
function localizeData(s) {
  if (typeof s !== 'string' || CUR_LANG === 'zh') return s;
  let out = s;
  for (const [from, to] of [...(DATA_DICT[CUR_LANG] || []), ...(NAME_DICT[CUR_LANG] || [])]) {
    if (out.includes(from)) out = out.split(from).join(to);
  }
  return out;
}
const localizeName = localizeData;

let CUR_LANG = 'zh';
let i18nAppliedFor = '';
function t(key) { return (I18N[CUR_LANG] && I18N[CUR_LANG][key]) || I18N.zh[key] || key; }
function tri(zh, hant, en) { return CUR_LANG === 'en' ? en : CUR_LANG === 'hant' ? hant : zh; }
function applyI18n(force) {
  if (!force && i18nAppliedFor === CUR_LANG) return;
  i18nAppliedFor = CUR_LANG;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const val = t(el.dataset.i18n);
    if (typeof val !== 'string') return;
    // 只替换文本节点，避免清空 <label> 内嵌的 input/select
    const node = Array.from(el.childNodes).find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
    if (node) node.textContent = val;
    else if (!el.children.length) el.textContent = val;
    else el.insertBefore(document.createTextNode(val), el.firstChild);
  });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
    const val = t(el.dataset.i18nPh);
    if (typeof val === 'string') el.placeholder = val;
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const val = t(el.dataset.i18nTitle);
    if (typeof val === 'string') el.title = val;
  });
  document.title = PROFILE.name ? `${PROFILE.name} · ${t('appSubShort')}` : t('appTitle');
  const titlePill = $('top-title-text');
  if (titlePill && titlePill.dataset.i18n) titlePill.textContent = t(titlePill.dataset.i18n);
  applyProfile();
  const aiBox = $('ai-input');
  if (aiBox && Object.values(SAMPLES).flat().includes(aiBox.value.trim())) aiBox.value = '';
  $('whale-bubble').textContent = (BUBBLE_LINES[CUR_LANG] || BUBBLE_LINES.zh)[0];
  if (PET.ready) petRefreshI18n();
  if (CURSOR_PACKS.length) buildSettingsUI();
  refreshDatePicker();
  renderAskStatus(); renderAskChips(); renderAskLog();
  if (state.overview) { renderHeader(); renderDashboard(); renderQuickOptions(); renderDevices(); renderRecords(); }
  state.draft = null;
  $('ai-result').classList.add('hidden');
  if (state.master) renderMaster();
  if (!$('profile-modal').classList.contains('hidden')) { renderAvatarOptions(); renderFrameOptions(); }
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (ERR_TEXT[CUR_LANG] && ERR_TEXT[CUR_LANG][data.code]) || localizeServerText(data.error || '') || t('toastRequestFailed')(res.status);
    throw new Error(msg);
  }
  return data;
}

function toast(message, kind = 'info') {
  if (!message) return;
  const el = document.createElement('div');
  el.className = 'toast' + (kind === 'err' ? ' err' : kind === 'warn' ? ' warn' : '');
  el.textContent = message;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function dtLocalNow() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function toDbDateTime(v) { return (v || '').replace('T', ' ').slice(0, 16); }

function stateLabel(s) {
  return { in_stock: t('legendIn'), active: t('legendOut'), overdue: t('stateOverdue'), returned: t('stateReturned') }[s] || s;
}

/* ---------- 数据与渲染 ---------- */
async function loadAll() {
  const asOf = $('as-of-select').value === 'today' ? '' : `?as_of=${$('as-of-select').value}`;
  const [boot, rec, master] = await Promise.all([
    api('/api/bootstrap' + asOf), api('/api/records' + asOf), api('/api/master-data'),
  ]);
  state.overview = boot.overview;
  state.devices = boot.devices;
  state.records = rec.records;
  state.modelMode = boot.model_mode;
  state.teachers = boot.teachers;
  state.master = master;
  renderHeader();
  renderDashboard();
  renderQuickOptions();
  renderDevices();
  renderRecords();
  renderMaster();
}

function renderHeader() {
  const o = state.overview;
  $('handover-at').textContent = o.handover_at;
  $('model-mode').textContent = state.modelMode === 'course_model'
    ? t('modelOnline') : t('modelOffline');
  $('model-pill').querySelector('.dot').className = 'dot ' + (state.modelMode === 'course_model' ? 'dot-cyan' : 'dot-amber');
}

/* ---------- 科技风数据大屏（渐变指标卡 / 环形占比 / 柱状图 / 圆形仪表） ---------- */
const DASH_VIEW = { kpi: 'state', bars: 'model' };
const VIEW_TITLES = {
  overview: 'navOverview', ai: 'panelAi', ask: 'panelAsk', quick: 'panelQuick',
  devices: 'panelDevices', master: 'navMaster', records: 'panelRecords',
};
/* 序号与左侧导航顺序严格一致（01 数据总览 … 07 登记簿流水） */
const VIEW_INDEX = {
  overview: '01', ai: '02', ask: '03', quick: '04', devices: '05', master: '06', records: '07',
};

function daysBefore(dateStr, n) {
  const d = new Date((dateStr || '2026-12-27') + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

function renderDashboard() {
  const o = state.overview;
  if (!o) return;
  renderKpiCards(o);
  renderDonut(o);
  renderBars(o);
  renderGauges(o);
}

function renderKpiCards(o) {
  const grid = $('kpi-gradient-grid');
  if (!grid) return;
  const unitDev = tri('台', '臺', 'units');
  const unitRec = tri('笔', '筆', 'entries');
  let cards;
  if (DASH_VIEW.kpi === 'state') {
    cards = [
      { g: 1, label: t('gTotal'), num: o.total_devices, unit: unitDev, sub: t('kpiTotalSub'), go: 'devices' },
      { g: 2, label: t('gInStock'), num: o.in_stock, unit: unitDev, sub: t('gInStockSub'), go: 'devices' },
      { g: 3, label: t('gOut'), num: o.out, unit: unitDev, sub: t('kpiOutSub'), go: 'devices' },
      { g: 4, label: t('gOverdue'), num: o.overdue, unit: unitDev, sub: t('kpiOverdueSub'), go: 'records' },
      { g: 5, label: t('gRecords'), num: o.total_records, unit: unitRec, sub: t('gRecordsSub'), go: 'records' },
      { g: 6, label: t('gToday'), num: o.checkout_today + o.checkin_today, unit: unitRec, sub: t('todaySub')(o.checkout_today, o.checkin_today), go: 'quick' },
    ];
  } else {
    const recs = state.records || [];
    const cutoff = daysBefore(o.as_of, 7);
    const out = recs.filter((r) => r.state === 'active' || r.state === 'overdue').length;
    const returned = recs.filter((r) => r.state === 'returned').length;
    const overdue = recs.filter((r) => r.state === 'overdue').length;
    const weekOut = recs.filter((r) => (r.checkout_at || '').slice(0, 10) >= cutoff).length;
    const weekIn = recs.filter((r) => (r.checkin_at || '').slice(0, 10) >= cutoff).length;
    cards = [
      { g: 1, label: t('gRecords'), num: o.total_records, unit: unitRec, sub: t('gRecordsSub'), go: 'records' },
      { g: 2, label: t('lgReturned'), num: returned, unit: unitRec, sub: t('checkedInByTeacher'), go: 'records' },
      { g: 3, label: t('lgOut'), num: out, unit: unitRec, sub: t('kpiOutSub'), go: 'records' },
      { g: 4, label: t('lgOverdue'), num: overdue, unit: unitRec, sub: t('kpiOverdueSub'), go: 'records' },
      { g: 5, label: t('last7Out'), num: weekOut, unit: unitRec, sub: cutoff, go: 'records' },
      { g: 6, label: t('last7In'), num: weekIn, unit: unitRec, sub: cutoff, go: 'records' },
    ];
  }
  grid.innerHTML = cards.map((c) => `
    <button type="button" class="grad-card g${c.g}" data-go="${c.go}">
      <span class="g-label">${escapeHtml(c.label)}</span>
      <span class="g-num">${c.num}<span class="g-unit">${escapeHtml(c.unit)}</span></span>
      <span class="g-sub">${escapeHtml(c.sub)}</span>
    </button>`).join('');
}

function renderDonut(o) {
  const wrap = $('donut-wrap'), legend = $('donut-legend');
  if (!wrap || !legend) return;
  const returned = (state.records || []).filter((r) => r.state === 'returned').length;
  const items = [
    { label: t('lgIn'), val: o.in_stock, color: '#3bc7ff' },
    { label: t('lgOut'), val: Math.max(0, o.out - o.overdue), color: '#ffb547' },
    { label: t('lgOverdue'), val: o.overdue, color: '#ff6178' },
    { label: t('lgReturned'), val: returned, color: '#3ce0a0' },
    { label: t('lgCheckouts'), val: o.total_records, color: '#8b7dff' },
    { label: t('lgModels'), val: (o.models || []).length, color: '#ffd76a' },
  ];
  const total = items.reduce((s, i) => s + Math.max(0, i.val), 0) || 1;
  const R = 52, C = 2 * Math.PI * R;
  let acc = 0;
  const arcs = items.map((it) => {
    const len = Math.max(0, it.val) / total * C;
    const seg = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${it.color}" stroke-width="16" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}" />`;
    acc += len;
    return seg;
  }).join('');
  const pct = o.total_devices ? Math.round(o.in_stock / o.total_devices * 100) : 0;
  wrap.innerHTML = `<div class="donut-box">
    <svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="${R}" fill="none" stroke="var(--line-soft)" stroke-width="16" />${arcs}</svg>
    <div class="donut-center"><b>${pct}%</b><span>${escapeHtml(t('gaugeIn'))}</span></div>
  </div>`;
  legend.innerHTML = items.map((i) => `<div class="lg-item"><i style="background:${i.color}"></i><span>${escapeHtml(i.label)}</span><b>${i.val}</b></div>`).join('');
}

function renderBars(o) {
  const box = $('bar-chart');
  if (!box) return;
  const map = new Map((o.models || []).map((m) => [m, 0]));
  if (DASH_VIEW.bars === 'model') {
    (state.devices || []).forEach((d) => map.set(d.model, (map.get(d.model) || 0) + 1));
  } else {
    (state.records || []).forEach((r) => map.set(r.model, (map.get(r.model) || 0) + 1));
  }
  const rows = [...map.entries()].sort((a, b) => b[1] - a[1]);
  const W = 600, H = 210, padL = 34, padR = 8, padT = 14, padB = 34;
  const max = Math.max(1, ...rows.map((r) => r[1]));
  const step = Math.max(1, Math.ceil(max / 4));
  const top = step * 4;
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const slot = innerW / Math.max(1, rows.length);
  const bw = Math.min(38, slot * 0.56);
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const y = padT + innerH * (1 - i / 4);
    grid += `<line class="grid-line" x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}"/>` +
      `<text class="axis-label" x="${padL - 6}" y="${y + 3}" text-anchor="end">${i * step}</text>`;
  }
  const bars = rows.map(([m, v], i) => {
    const h = v / top * innerH;
    const x = padL + slot * i + (slot - bw) / 2;
    const y = padT + innerH - h;
    const short = localizeData(m.replace(' 模块', '').replace('ESP32-DevKitC', 'ESP32'));
    return `<rect class="bar-rect" data-model="${escapeHtml(m)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(2, h).toFixed(1)}" rx="3" fill="url(#barGrad)"><title>${escapeHtml(m)}: ${v}</title></rect>` +
      `<text class="axis-label" x="${(x + bw / 2).toFixed(1)}" y="${H - 12}" text-anchor="middle">${escapeHtml(short)}</text>`;
  }).join('');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax meet">
    <defs><linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="var(--bar-top)"/><stop offset="100%" stop-color="var(--bar-bottom)"/>
    </linearGradient></defs>${grid}${bars}</svg>`;
  box.querySelectorAll('.bar-rect').forEach((r) => {
    r.onclick = () => {
      $('device-filter').value = r.dataset.model;
      switchView('devices');
      renderQuickOptions();
      renderDevices();
    };
  });
}

function renderGauges(o) {
  const row = $('gauge-row');
  if (!row) return;
  const returned = (state.records || []).filter((r) => r.state === 'returned');
  const onTime = returned.filter((r) => !r.due_date || !r.checkin_at || r.checkin_at.slice(0, 10) <= r.due_date).length;
  const items = [
    { cls: 'amber', pct: o.total_devices ? Math.round(o.out / o.total_devices * 100) : 0, num: o.out, label: t('gaugeOut'), color: 'var(--amber)' },
    { cls: 'blue', pct: o.total_devices ? Math.round(o.in_stock / o.total_devices * 100) : 0, num: o.in_stock, label: t('gaugeIn'), color: 'var(--blue)' },
    { cls: 'green', pct: returned.length ? Math.round(onTime / returned.length * 100) : 0, num: onTime, label: t('gaugeOnTime'), color: 'var(--green)' },
  ];
  row.innerHTML = items.map((it) => {
    const R = 34, C = 2 * Math.PI * R, len = C * it.pct / 100;
    return `<div class="gauge-item ${it.cls}" title="${escapeHtml(t('gaugeHint'))}">
      <div class="gauge-ring"><svg viewBox="0 0 82 82">
        <circle cx="41" cy="41" r="${R}" fill="none" stroke="var(--line-soft)" stroke-width="6"/>
        <circle cx="41" cy="41" r="${R}" fill="none" stroke="${it.color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${len.toFixed(1)} ${(C - len).toFixed(1)}"/>
      </svg><div class="gauge-pct">${it.pct}%</div></div>
      <div class="gauge-num">${it.num}</div><div class="gauge-label">${escapeHtml(it.label)}</div></div>`;
  }).join('');
}

function switchView(view) {
  if (view === 'settings') { $('settings-modal').classList.remove('hidden'); return; }
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.view === view));
  const pill = $('top-title-text');
  pill.dataset.i18n = VIEW_TITLES[view] || 'navOverview';
  pill.textContent = t(pill.dataset.i18n);
  $('top-index').textContent = VIEW_INDEX[view] || '01';
  if (view === 'overview' && state.overview) renderBars(state.overview);
  if (view === 'ask') loadAskStatus();
}

function initNav() {
  $('nav-list').addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-item');
    if (!btn) return;
    hideMenu();
    switchView(btn.dataset.view);
  });
  document.querySelector('.dash-kpi-panel').addEventListener('click', (e) => {
    const tab = e.target.closest('.dash-tab');
    if (tab) {
      DASH_VIEW.kpi = tab.dataset.dash === 'flow' ? 'flow' : 'state';
      document.querySelectorAll('.dash-kpi-panel .dash-tab').forEach((x) => x.classList.toggle('active', x === tab));
      renderKpiCards(state.overview);
      return;
    }
    const card = e.target.closest('.grad-card');
    if (card) switchView(card.dataset.go);
  });
  document.querySelector('.dash-bars-panel').addEventListener('click', (e) => {
    const tab = e.target.closest('.dash-tab');
    if (tab) {
      DASH_VIEW.bars = tab.dataset.dash === 'history' ? 'history' : 'model';
      document.querySelectorAll('.dash-bars-panel .dash-tab').forEach((x) => x.classList.toggle('active', x === tab));
      renderBars(state.overview);
    }
  });
}

function renderQuickOptions() {
  const sel = $('q-asset');
  const keyword = ($('device-filter').value || '').trim().toLowerCase();
  const filtered = state.devices.filter((d) => !keyword ||
    [d.asset_id, d.name, d.model, d.borrower || ''].some((v) => (v || '').toLowerCase().includes(keyword)));
  const prev = sel.value;
  sel.innerHTML = filtered.map((d) => {
    const tag = d.state === 'in_stock' ? t('legendIn') : d.state === 'overdue'
      ? `${t('legendOverdue')} · ${d.borrower}` : `${t('legendOut')} · ${d.borrower}`;
    return `<option value="${d.asset_id}">${d.asset_id} · ${escapeHtml(localizeData(d.name))} (${tag})</option>`;
  }).join('');
  if (prev && filtered.some((d) => d.asset_id === prev)) {
    sel.value = prev;
  } else {
    const firstAvailable = filtered.find((d) => d.state === 'in_stock') || filtered[0];
    if (firstAvailable) sel.value = firstAvailable.asset_id;
  }
  updateQuickStatus();

  const teacherOpts = state.teachers.map((t) => `<option value="${t}">${t}</option>`).join('');
  $('q-teacher').innerHTML = teacherOpts;
  $('q-checkin-teacher').innerHTML = teacherOpts;
  if (!$('q-at').value) $('q-at').value = dtLocalNow();
  if (!$('q-checkout-at').value) $('q-checkout-at').value = dtLocalNow();
}

function updateQuickStatus() {
  const d = state.devices.find((x) => x.asset_id === $('q-asset').value);
  const box = $('quick-status');
  box.className = 'quick-status';
  if (!d) { box.textContent = ''; return; }
  if (state.quickAction === 'checkout') {
    if (d.state !== 'in_stock') {
      box.className = 'quick-status err';
      box.textContent = t('quickStatusHeld')(d.asset_id, d.borrower);
    } else {
      box.className = 'quick-status ok';
      box.textContent = t('quickStatusAvail')(d.asset_id, localizeData(d.home_location));
    }
  } else {
    if (d.state === 'in_stock') {
      box.className = 'quick-status err';
      box.textContent = t('quickStatusNone')(d.asset_id);
    } else {
      box.textContent = t('quickStatusOut')(d.asset_id, d.borrower, d.ledger_ref, d.due_date || t('unknown'));
    }
  }
}

function renderDevices() {
  const keyword = ($('device-filter').value || '').trim().toLowerCase();
  const filtered = state.devices.filter((d) => !keyword ||
    [d.asset_id, d.name, d.model, d.home_location, d.borrower || ''].some((v) => (v || '').toLowerCase().includes(keyword)));
  $('device-grid').innerHTML = filtered.map((d) => `
    <button class="device-cell ${d.state}" data-asset="${d.asset_id}">
      <div class="device-id">${d.asset_id}</div>
      <div class="device-name">${escapeHtml(localizeData(d.name))} · ${escapeHtml(localizeData(d.model))}</div>
      <div class="device-state">
        <span class="state-${d.state}">● ${d.state === 'in_stock' ? t('legendIn') : d.state === 'overdue' ? t('stateOverdue') : t('legendOut')}</span>
        <span class="mono">${t('times')(d.history_count)}</span>
      </div>
      <div class="device-borrower">${d.borrower ? escapeHtml(d.borrower) + (d.due_date ? ' · ' + d.due_date : ' · ' + t('unknownDue')) : escapeHtml(localizeData(d.home_location))}</div>
    </button>`).join('');
  $('device-grid').querySelectorAll('.device-cell').forEach((btn) => {
    btn.onclick = () => openDevice(btn.dataset.asset);
  });
}

/* ---------- 基础资料维护：新增设备 / 经手老师 ---------- */
function renderMaster() {
  const md = state.master || { models: [], home_locations: [] };
  $('m-model-list').innerHTML = md.models.map((v) => `<option value="${escapeHtml(v)}"></option>`).join('');
  $('m-location-list').innerHTML = md.home_locations.map((v) => `<option value="${escapeHtml(v)}"></option>`).join('');

  const added = state.devices.filter((d) => (d.history_count || 0) === 0);
  $('master-device-summary').textContent = t('masterDeviceCount')(state.devices.length);
  $('master-device-list').innerHTML = added.length
    ? added.slice(-8).reverse().map((d) => `
      <div class="master-device-row" data-device="${escapeHtml(d.asset_id)}">
        <span class="mono">${escapeHtml(d.asset_id)}</span>
        <span class="grow">${escapeHtml(localizeData(d.name))} · ${escapeHtml(localizeData(d.model))} · ${escapeHtml(localizeData(d.home_location))}</span>
        <button type="button" class="btn btn-ghost btn-sm" data-del-device="${escapeHtml(d.asset_id)}">${t('mDelete')}</button>
      </div>`).join('')
    : `<div class="chip-empty">${t('mNoCustom')}</div>`;
  $('master-device-list').querySelectorAll('[data-del-device]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api('/api/devices/' + encodeURIComponent(btn.dataset.delDevice), { method: 'DELETE' });
        await loadAll();
        toast(t('toastDeviceRemoved') + btn.dataset.delDevice);
      } catch (err) { toast(err.message, 'err'); }
    };
  });

  $('master-teacher-list').innerHTML = state.teachers.map((name) => `
    <span class="chip">${escapeHtml(name)}<button type="button" data-del-teacher="${escapeHtml(name)}" title="${t('mDelete')}">×</button></span>`).join('');
  $('master-teacher-list').querySelectorAll('[data-del-teacher]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api('/api/teachers/' + encodeURIComponent(btn.dataset.delTeacher), { method: 'DELETE' });
        await loadAll();
        toast(t('toastTeacherRemoved') + btn.dataset.delTeacher);
      } catch (err) { toast(err.message, 'err'); }
    };
  });

  const refs = [...new Set([...md.models, ...md.home_locations])];
  $('master-ref-list').innerHTML = refs.map((v) => `<span class="chip">${escapeHtml(localizeData(v))}</span>`).join('');
}

function initMaster() {
  $('btn-go-master').onclick = () => switchView('master');
  $('master-device-form').onsubmit = async (e) => {
    e.preventDefault();
    const payload = {
      asset_id: $('m-asset').value.trim(),
      name: $('m-name').value.trim(),
      model: $('m-model').value.trim(),
      home_location: $('m-location').value.trim(),
    };
    try {
      await api('/api/devices', { method: 'POST', body: JSON.stringify(payload) });
      $('master-device-form').reset();
      await loadAll();
      toast(t('toastDeviceAdded') + payload.asset_id.toUpperCase());
    } catch (err) { toast(err.message, 'err'); }
  };
  $('master-teacher-form').onsubmit = async (e) => {
    e.preventDefault();
    const name = $('m-teacher').value.trim();
    try {
      await api('/api/teachers', { method: 'POST', body: JSON.stringify({ name }) });
      $('m-teacher').value = '';
      await loadAll();
      toast(t('toastTeacherAdded') + name);
    } catch (err) { toast(err.message, 'err'); }
  };
}

function filteredRecords() {
  const q = ($('record-q').value || '').trim().toLowerCase();
  const st = $('record-state').value;
  return state.records.filter((r) => {
    if (st && r.state !== st) return false;
    if (!q) return true;
    return [r.ledger_ref, r.asset_id, r.borrower, r.purpose, r.device_name, r.model, r.checkout_teacher]
      .some((v) => (v || '').toLowerCase().includes(q));
  });
}

function renderRecords() {
  const rows = filteredRecords();
  $('records-body').innerHTML = rows.map((r) => `
    <tr class="row-${r.state}">
      <td class="mono">${r.ledger_ref}</td>
      <td class="mono">${r.asset_id}</td>
      <td>${escapeHtml(localizeData(r.device_name))} / ${escapeHtml(localizeData(r.model))}</td>
      <td>${escapeHtml(r.borrower)}</td>
      <td>${escapeHtml(r.purpose ? localizeData(r.purpose) : '—')}</td>
      <td class="mono">${r.checkout_at} <span style="color:var(--muted)">${escapeHtml(r.checkout_teacher || '')}</span></td>
      <td class="mono">${r.due_date || `<span style="color:var(--muted)">${t('unknown')}</span>`}</td>
      <td class="mono">${r.checkin_at ? r.checkin_at + ' ' + escapeHtml(r.checkin_teacher || '') : `<span style="color:var(--amber)">${t('notCheckedIn')}</span>`}</td>
      <td><span class="st-pill st-${r.state}">${stateLabel(r.state)}</span></td>
      <td><button class="btn btn-ghost btn-sm" data-edit="${r.id}">${t('edit')}</button></td>
    </tr>`).join('') || `<tr><td colspan="10" style="text-align:center;color:var(--muted)">${t('noRecords')}</td></tr>`;
  $('records-body').querySelectorAll('[data-edit]').forEach((btn) => {
    btn.onclick = () => openRecordEdit(Number(btn.dataset.edit));
  });
}

/* ---------- 快捷办理 ---------- */
function switchQuick(action) {
  state.quickAction = action;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.action === action));
  const out = action === 'checkout';
  $('q-borrower-wrap').style.display = out ? '' : 'none';
  $('q-purpose-wrap').style.display = out ? '' : 'none';
  $('q-due').closest('.form-row').style.display = out ? '' : 'none';
  $('q-checkin-teacher-wrap').style.display = out ? 'none' : '';
  $('q-checkout-at-wrap').style.display = out ? '' : 'none';
  $('btn-quick-submit').textContent = out ? t('btnQuickSubmit') : t('btnQuickCheckin');
  updateQuickStatus();
}

$('quick-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const asset_id = $('q-asset').value;
  const teacher = state.quickAction === 'checkout' ? $('q-teacher').value : $('q-checkin-teacher').value;
  const payload = { asset_id, teacher };
  if (state.quickAction === 'checkout') {
    Object.assign(payload, {
      borrower: $('q-borrower').value.trim(),
      purpose: $('q-purpose').value.trim(),
      due_date: $('q-due').value || null,
      at: toDbDateTime($('q-checkout-at').value) || undefined,
    });
  } else {
    payload.at = toDbDateTime($('q-at').value) || undefined;
  }
  try {
    const res = await api(state.quickAction === 'checkout' ? '/api/checkout' : '/api/checkin', {
      method: 'POST', body: JSON.stringify(payload),
    });
    toast(`${state.quickAction === 'checkout' ? t('toastCheckedOut') : t('toastCheckedIn')}${t('toastSaved')}${res.record.ledger_ref} · ${asset_id}`, 'info');
    $('q-borrower').value = ''; $('q-purpose').value = ''; $('q-due').value = '';
    await loadAll();
  } catch (err) {
    toast(err.message, 'err');
  }
});

/* ---------- AI 整理与核对 ---------- */
const SAMPLES = {
  zh: [
    '黄博远想借 ESP32，DK-06，串口联调，下周一送回',
    '韦可欣把 DK-08 放在值班台上了，请老师点收',
    '周老师，下午排迎宾动作，能把 Yanshee 那台 RB-03 带走吗？下周五拿回来',
    '上次那块 ESP32 借我一下',
  ],
  hant: [
    '黃博遠想借 ESP32，DK-06，串口聯調，下週一送回',
    '韋可欣把 DK-08 放在值班台上了，請老師點收',
    '周老師，下午排迎賓動作，能把 Yanshee 那台 RB-03 帶走嗎？下週五拿回來',
    '上次那塊 ESP32 借我一下',
  ],
  en: [
    'Borrower wants ESP32 DK-06 for serial debugging, returns Monday',
    'DK-08 was left on the duty desk, please teacher check in',
    'Teacher Zhou, can we take Yanshee RB-03 for the reception demo? Back next Friday',
    'Can I borrow that ESP32 from last time?',
  ],
};

$('btn-sample').onclick = () => {
  const list = SAMPLES[CUR_LANG] || SAMPLES.zh;
  $('ai-input').value = list[Math.floor(Math.random() * list.length)];
  $('ai-input').focus();
};

$('btn-parse').onclick = async () => {
  const text = $('ai-input').value.trim();
  if (!text) return toast(t('toastParseEmpty'), 'warn');
  const btn = $('btn-parse');
  btn.disabled = true; btn.textContent = t('parsing');
  document.body.classList.add('is-busy');
  try {
    const res = await api('/api/parse', { method: 'POST', body: JSON.stringify({ text }) });
    state.draft = res;
    renderDraft();
  } catch (err) {
    toast(err.message, 'err');
  } finally {
    btn.disabled = false; btn.textContent = t('btnParse');
    document.body.classList.remove('is-busy');
  }
};

function renderDraft() {
  const r = state.draft;
  const box = $('ai-result');
  box.classList.remove('hidden');
  const badge = r.status === 'ok'
    ? `<span class="badge badge-ok">${t('draftOk')}</span>`
    : r.status === 'needs_review'
      ? `<span class="badge badge-warn">${t('draftReview')}</span>`
      : `<span class="badge badge-err">${t('draftFailed')}</span>`;
  const source = r.source === 'course_model' ? t('sourceModel') : t('sourceStub');
  const intentName = { checkout: t('intentCheckout'), checkin: t('intentCheckin'), query: t('intentQuery'), unknown: t('intentUnknown') }[r.intent] || r.intent;
  const evidence = r.evidence.length
    ? `<div class="evidence-box"><b>${escapeHtml(t('evidenceLabel'))}</b>${r.evidence.map(escapeHtml).join(' ｜ ')}</div>` : '';
  const issues = r.issues.length
    ? `<ul class="issue-list">${r.issues.map((x) => `<li>${escapeHtml(localizeServerText(x))}</li>`).join('')}</ul>` : '';
  const candidates = r.candidates.length
    ? `<div class="candidate-list">${escapeHtml(t('candidatesLabel'))}${r.candidates.map((c) => `<button class="candidate-btn" data-cand="${c}">${c}</button>`).join('')}</div>` : '';

  let form = '';
  if (r.status !== 'failed' && (r.intent === 'checkout' || r.intent === 'checkin')) {
    const d = r.draft;
    const options = state.devices.map((x) => `<option value="${x.asset_id}" ${x.asset_id === d.asset_id ? 'selected' : ''}>${x.asset_id} · ${escapeHtml(localizeData(x.name))} (${x.state === 'in_stock' ? t('legendIn') : t('legendOut')})</option>`).join('');
    form = `
      <div class="draft-grid">
        <label>${t('draftIntent')}<select id="d-intent">
          <option value="checkout" ${r.intent === 'checkout' ? 'selected' : ''}>${t('intentCheckout')}</option>
          <option value="checkin" ${r.intent === 'checkin' ? 'selected' : ''}>${t('intentCheckin')}</option>
        </select></label>
        <label>${t('draftAsset')}<select id="d-asset"><option value="">${t('draftSelect')}</option>${options}</select></label>
        <label>${t('labelBorrower')}<input id="d-borrower" value="${escapeHtml(d.borrower || '')}" /></label>
        <label>${t('labelPurpose')}<input id="d-purpose" value="${escapeHtml(d.purpose || '')}" /></label>
        <label>${t('labelDue')}<input id="d-due" type="date" value="${escapeHtml(d.due_date || '')}" /></label>
        <label>${t('labelTeacher')}<select id="d-teacher"><option value="">${t('draftSelect')}</option>${state.teachers.map((x) => `<option value="${x}" ${x === d.teacher ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      </div>
      <div class="result-actions">
        <button class="btn btn-primary" id="d-confirm">${t('draftConfirm')}</button>
        <button class="btn btn-ghost" id="d-clear">${t('draftClear')}</button>
      </div>`;
  }
  box.innerHTML = `
    <div class="result-head">${badge}
      <span class="badge badge-ok">${source}</span>
      <span class="result-note">${t('detectedIntent')}<b>${intentName}</b> · ${escapeHtml(localizeServerText(r.message))}</span>
    </div>
    ${evidence}${candidates}${issues}${form}`;

  box.querySelectorAll('[data-cand]').forEach((btn) => {
    btn.onclick = () => { if ($('d-asset')) $('d-asset').value = btn.dataset.cand; };
  });
  if ($('d-clear')) $('d-clear').onclick = () => box.classList.add('hidden');
  if ($('d-confirm')) $('d-confirm').onclick = confirmDraft;
}

async function confirmDraft() {
  const intent = $('d-intent').value;
  const asset_id = $('d-asset').value;
  const teacher = $('d-teacher').value;
  if (!asset_id) return toast(t('toastConfirmAsset'), 'warn');
  if (!teacher) return toast(t('toastConfirmTeacher'), 'warn');
  const payload = { asset_id, teacher };
  if (intent === 'checkout') {
    payload.borrower = $('d-borrower').value.trim();
    payload.purpose = $('d-purpose').value.trim();
    payload.due_date = $('d-due').value || null;
    if (!payload.borrower) return toast(t('toastConfirmBorrower'), 'warn');
  }
  try {
    const res = await api(intent === 'checkout' ? '/api/checkout' : '/api/checkin', {
      method: 'POST', body: JSON.stringify(payload),
    });
    toast(`${intent === 'checkout' ? t('toastCheckedOut') : t('toastCheckedIn')}${t('toastSigned')}${res.record.ledger_ref} · ${asset_id}`);
    $('ai-result').classList.add('hidden');
    $('ai-input').value = '';
    await loadAll();
  } catch (err) {
    toast(err.message, 'err');
  }
}

/* ---------- 弹窗：设备详情与更正 ---------- */
function openModal(title, html) {
  $('modal-title').textContent = title;
  $('modal-body').innerHTML = html;
  $('modal').classList.remove('hidden');
}
$('modal-close').onclick = () => $('modal').classList.add('hidden');
$('modal').onclick = (e) => { if (e.target === $('modal')) $('modal').classList.add('hidden'); };

async function openDevice(asset_id) {
  const d = state.devices.find((x) => x.asset_id === asset_id);
  if (!d) return;
  const history = state.records.filter((r) => r.asset_id === asset_id);
  const rows = history.map((r) => `
    <tr>
      <td class="mono">${r.ledger_ref}</td><td>${escapeHtml(r.borrower)}</td>
      <td>${escapeHtml(r.purpose ? localizeData(r.purpose) : '—')}</td><td class="mono">${r.checkout_at}</td>
      <td class="mono">${r.due_date || t('unknown')}</td>
      <td class="mono">${r.checkin_at || t('notCheckedIn')}</td>
      <td><span class="st-pill st-${r.state}">${stateLabel(r.state)}</span></td>
      <td><button class="btn btn-ghost btn-sm" data-edit="${r.id}">${t('edit')}</button></td>
    </tr>`).join('');
  openModal(`${asset_id} · ${localizeData(d.name)}（${localizeData(d.model)}）`, `
    <div class="kv-grid">
      <div class="kv"><span>${t('kvAssetLoc')}</span><b>${asset_id} · ${escapeHtml(localizeData(d.home_location))}</b></div>
      <div class="kv"><span>${t('kvCurrentState')}</span><b>${stateLabel(d.state)}${d.borrower ? ' · ' + escapeHtml(d.borrower) : ''}</b></div>
      <div class="kv"><span>${t('kvCheckoutDue')}</span><b>${d.checkout_at || '—'} / ${d.due_date || t('unknown')}</b></div>
      <div class="kv"><span>${t('kvHistoryCount')}</span><b>${d.history_count} ${t('entryUnit')}</b></div>
    </div>
    <div class="table-wrap" style="padding:0">
      <table class="ledger-table" style="min-width:640px">
        <thead><tr><th>${t('thRef')}</th><th>${t('thBorrower')}</th><th>${t('thPurpose')}</th><th>${t('thCheckoutAt')}</th><th>${t('thDue')}</th><th>${t('thCheckinAt')}</th><th>${t('thStatus')}</th><th>${t('thOp')}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`);
  $('modal-body').querySelectorAll('[data-edit]').forEach((btn) => {
    btn.onclick = () => openRecordEdit(Number(btn.dataset.edit));
  });
}

function openRecordEdit(id) {
  const r = state.records.find((x) => x.id === id);
  if (!r) return;
  openModal(`${t('editTitlePrefix')} · ${r.ledger_ref}（${r.asset_id}）`, `
    <div class="kv-grid">
      <div class="kv"><span>${t('kvDevice')}</span><b>${r.asset_id} · ${escapeHtml(localizeData(r.device_name))}</b></div>
      <div class="kv"><span>${t('kvCurrentState')}</span><b><span class="st-pill st-${r.state}">${stateLabel(r.state)}</span></b></div>
    </div>
    <div class="edit-form">
      <label>${t('editBorrower')}<input id="e-borrower" value="${escapeHtml(r.borrower)}" /></label>
      <label>${t('editPurpose')}<input id="e-purpose" value="${escapeHtml(r.purpose)}" /></label>
      <label>${t('editDue')}<input id="e-due" type="date" value="${escapeHtml(r.due_date || '')}" /></label>
      <label>${t('editCheckoutAt')}<input id="e-checkout-at" value="${escapeHtml(r.checkout_at)}" /></label>
      <label>${t('editCheckinAt')}<input id="e-checkin-at" value="${escapeHtml(r.checkin_at || '')}" placeholder="YYYY-MM-DD HH:MM" /></label>
      <label>${t('editCheckinTeacher')}<input id="e-checkin-teacher" value="${escapeHtml(r.checkin_teacher || '')}" /></label>
    </div>
    <div style="margin-top:14px;display:flex;gap:8px">
      <button class="btn btn-primary" id="e-save">${t('editSave')}</button>
      <button class="btn btn-ghost" id="e-cancel">${t('editCancel')}</button>
    </div>`);
  $('e-cancel').onclick = () => $('modal').classList.add('hidden');
  $('e-save').onclick = async () => {
    const changes = {
      borrower: $('e-borrower').value.trim(),
      purpose: $('e-purpose').value.trim(),
      due_date: $('e-due').value || null,
      checkout_at: $('e-checkout-at').value.trim(),
      checkin_at: $('e-checkin-at').value.trim() || null,
      checkin_teacher: $('e-checkin-teacher').value.trim(),
    };
    try {
      await api(`/api/records/${id}`, { method: 'PATCH', body: JSON.stringify({ changes }) });
      toast(t('toastCorrectionSaved'));
      $('modal').classList.add('hidden');
      await loadAll();
    } catch (err) {
      toast(err.message, 'err');
    }
  };
}

/* ---------- 系统设置 + 右上角 Q 版角色组件（无眼睛跟随，事件委托 + 原位同步） ---------- */
const SETTINGS_KEY = 'duty_settings_v3';
const SETTINGS_DEFAULT = {
  theme: 'tech', lang: 'zh',
  cursorPack: 'dafeiyu', cursorEnabled: true, cursorSize: 64, cursorFx: true, dragFx: true,
  charSkin: 'deepseek', charSize: 'medium', hidden: false,
  animations: true, charAnim: true, charAutoAction: true, petWork: true, bubble: true, movable: true,
  charX: null, charY: null,
  compact: false, reducedMotion: false,
};
const THEMES = [
  { id: 'tech', name: '科技风格', hant: '科技風格', en: 'Tech', swatch: 'linear-gradient(135deg,#061d33,#24e6ff)', fg: '#24e6ff' },
  { id: 'business', name: '商务风格', hant: '商務風格', en: 'Business', swatch: 'linear-gradient(135deg,#f1f4f8,#1d3a63)', fg: '#1d3a63' },
  { id: 'cartoon', name: '卡通风格', hant: '卡通風格', en: 'Cartoon', swatch: 'linear-gradient(135deg,#ffe8c8,#ff9a62)', fg: '#e86b3c' },
  { id: 'healing', name: '治愈风格', hant: '療癒風格', en: 'Healing', swatch: 'linear-gradient(135deg,#e3f1e8,#6bbf90)', fg: '#4a9d72' },
  { id: 'minimal', name: '简洁风格', hant: '簡潔風格', en: 'Minimal', swatch: 'linear-gradient(135deg,#ffffff,#d8d8dc)', fg: '#22242a' },
  { id: 'night', name: '夜间风格', hant: '夜間風格', en: 'Night', swatch: 'linear-gradient(135deg,#151326,#b69cff)', fg: '#b69cff' },
];
const SIZE_PX = { small: 108, medium: 144, large: 196 };
const CUR_SIZES = [48, 64, 80];
const CUR_STATE_LABELS = {
  zh: ['正常选择', '后台运行', '帮助选择', '忙', '精确选择', '文本选择', '手写',
    '不可用', '垂直调整大小', '水平调整大小', '沿对角线调整大小1', '沿对角线调整大小2',
    '移动', '候选', '链接选择', '位置选择', '个人选择'],
  hant: ['正常選擇', '後台運行', '幫助選擇', '忙', '精確選擇', '文字選擇', '手寫',
    '不可用', '垂直調整大小', '水平調整大小', '沿對角線調整大小1', '沿對角線調整大小2',
    '移動', '候選', '連結選擇', '位置選擇', '個人選擇'],
  en: ['Normal', 'Background', 'Help', 'Busy', 'Precision', 'Text', 'Handwriting',
    'Unavailable', 'Vertical resize', 'Horizontal resize', 'Diagonal resize 1', 'Diagonal resize 2',
    'Move', 'Alternate', 'Link select', 'Position', 'Person select'],
};
let S = { ...SETTINGS_DEFAULT };
try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  if (saved && typeof saved === 'object') {
    S = { ...SETTINGS_DEFAULT, ...saved };
    // 只保留合法值，避免旧偏好导致异常
    if (!THEMES.some((x) => x.id === S.theme)) S.theme = 'tech';
    if (!['zh', 'zh-Hant', 'en'].includes(S.lang)) S.lang = 'zh';
    if (!SIZE_PX[S.charSize]) S.charSize = 'medium';
    if (!CUR_SIZES.includes(Number(S.cursorSize))) S.cursorSize = 64;
    if (!Number.isFinite(S.charX) || !Number.isFinite(S.charY)) { S.charX = null; S.charY = null; }
    delete S.eyeFollow;
    // v2 迁移：旧版本允许关掉帧动画 / 固定桌宠 / 关掉自动表演，导致桌宠静止、变糊、点击弹跳。
    // 新版桌宠永远逐帧动态、默认可拖动、默认随机自动播放，旧偏好一次性纠正。
    S.charAnim = true;
    if (saved.ver !== 2) {
      S.charAutoAction = true;
      S.movable = true;
      S.ver = 2;
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(S)); } catch (e) { /* 忽略 */ }
    }
  }
} catch (e) { S = { ...SETTINGS_DEFAULT }; }
let CURSOR_PACKS = [], CURSOR_STATES = [];
let lastMenuPos = { x: 0, y: 0 };
const COMP_TOGGLES = [
  ['animations', 'optAnimations'],
  ['charAutoAction', 'optCharAutoAction'], ['petWork', 'optPetWork'],
  ['bubble', 'optBubble'], ['cursorEnabled', 'optCursor'], ['movable', 'optMovable'],
];
const EXTRA_TOGGLES = [
  ['compact', 'optCompact'], ['reducedMotion', 'optReducedMotion'],
];
const CURSOR_FX_TOGGLES = [
  ['cursorFx', 'optCursorFx'], ['dragFx', 'optDragFx'],
];
const BUBBLE_LINES = {
  zh: [
    '按资产编号核对贴纸哦～',
    '群里说已还，也要老师点收才算归还！',
    '同型号有好几台，不能只凭"上次那块"判断呢。',
    '约定日到了也别急，先点收再销账～',
    '登记簿可以查以前借给谁、什么时候还的。',
    '右键我可以换皮肤、调大小或切换固定/移动哦～',
  ],
  hant: [
    '按資產編號核對貼紙哦～',
    '群裡說已還，也要老師點收才算歸還！',
    '同型號有好幾台，不能只憑「上次那塊」判斷呢。',
    '約定日到了也別急，先點收再銷賬～',
    '登記簿可以查以前借給誰、什麼時候還的。',
    '右鍵我可以換皮膚、調大小或切換固定／移動哦～',
  ],
  en: [
    'Check the asset tag before logging~',
    'A chat "returned" still needs teacher check-in!',
    'Several units share a model — never guess by memory.',
    'Past due? Check in first, then close the record.',
    'The ledger keeps past borrowers and return times.',
    'Right-click me to change skin, size, or pin/move.',
  ],
};

const HOVER_LINES = {
  zh: ['嗨，我一直在这里陪着你～', '需要帮忙就右键点我哦～', '今天也要好好值班呀！', '点我一下，我有小动作要表演！', '拖着我到处走走也可以哦～', '右键可以给我投喂小零食～'],
  hant: ['嗨，我一直在這裡陪著你～', '需要幫忙就右鍵點我哦～', '今天也要好好值班呀！', '點我一下，我有小動作要表演！', '拖著我到處走走也可以哦～', '右鍵可以給我餵食小零食～'],
  en: ['Hi, I am right here with you~', 'Right-click me if you need anything~', 'Have a great shift today!', 'Click me — I have a little move to show!', 'You can drag me around too~', 'Right-click to feed me a snack~'],
};
const FEED_LINES = {
  zh: ['谢谢投喂！好好吃～', '哇，是小零食！', '吃饱了，能量满满！', '再来一口也没问题～'],
  hant: ['謝謝餵食！好好吃～', '哇，是小零食！', '吃飽了，能量滿滿！', '再來一口也沒問題～'],
  en: ['Thanks for the treat! Yummy~', 'Ooh, a snack!', 'Fueled up, ready to go!', 'I could eat one more~'],
};

function saveS() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(S)); } catch (e) { /* 无痕模式忽略 */ }
}

function applyCharPos() {
  const el = $('whale');
  if (!el) return;
  if (Number.isFinite(S.charX) && Number.isFinite(S.charY)) {
    el.style.left = S.charX + 'px';
    el.style.top = S.charY + 'px';
    el.style.right = 'auto';
  } else {
    el.style.left = ''; el.style.top = ''; el.style.right = '';
  }
}

function applySettings(opts = {}) {
  CUR_LANG = S.lang === 'en' ? 'en' : S.lang === 'zh-Hant' ? 'hant' : 'zh';
  document.body.dataset.theme = S.theme;
  document.body.classList.toggle('compact', !!S.compact);
  document.body.classList.toggle('no-anim', !S.animations || !!S.reducedMotion);
  document.body.classList.toggle('bubble-off', !S.bubble);
  document.documentElement.style.setProperty('--whale-width', (SIZE_PX[S.charSize] || SIZE_PX.medium) + 'px');
  $('whale').classList.toggle('movable', !!S.movable);
  $('whale').classList.toggle('hidden', !!S.hidden);
  $('whale-restore').classList.toggle('hidden', !S.hidden);
  applyCharPos();
  applyI18n();
  syncMenu();
  syncPageMenu();
  syncSettingsUI();
  syncCursorFx();
  syncCharAnim();
}

/* ---------- 鼠标皮肤：全部由浮层 canvas 渲染（精灵图逐帧，状态切换零重载） ---------- */
function updateCursorPreview() {
  const box = $('cursor-preview');
  const label = $('cursor-preview-label');
  const pimg = $('cursor-preview-img');
  if (!box || !label) return;
  const pack = CURSOR_PACKS.find((p) => p.id === S.cursorPack);
  label.textContent = `${pack ? localizeName(pack.name) : localizeName('大肥鱼')} · ${S.cursorSize}px`;
  if (pimg) {
    if (pack) { pimg.src = `${pack.dir}/pointer.png`; pimg.classList.remove('hidden'); }
    else pimg.classList.add('hidden');
  }
  box.style.cursor = S.cursorEnabled ? 'var(--cur-pointer, pointer)' : 'pointer';
  // 仅当全部状态弹窗处于打开状态时才同步刷新，避免每次设置变化重建 17 张图片 DOM
  if (!$('cursor-gallery-modal').classList.contains('hidden')) renderCursorGallery();
}

/* ---------- 当前鼠标皮肤的全部光标状态预览（按需渲染 + 缓存） ---------- */
let galleryBuiltKey = '';
function renderCursorGallery(force) {
  const grid = $('cursor-gallery-grid');
  const hint = $('cursor-gallery-hint');
  if (!grid || !CURSOR_PACKS.length || !CURSOR_STATES.length) return;
  const pack = CURSOR_PACKS.find((p) => p.id === S.cursorPack) || CURSOR_PACKS[0];
  const key = `${pack.id}:${CUR_LANG}`;
  if (hint) hint.textContent = `${localizeName(pack.name)} · ${S.cursorSize}px · ${t('cursorGalleryHint')}`;
  if (!force && key === galleryBuiltKey) return;
  galleryBuiltKey = key;
  const labels = CUR_STATE_LABELS[CUR_LANG] || CUR_STATE_LABELS.zh;
  grid.innerHTML = CURSOR_STATES.map((st, i) => `
    <div class="cursor-gallery-item">
      <img src="${pack.dir}/${st}.png" alt="${escapeHtml(labels[i] || st)}" loading="lazy" />
      <span>${escapeHtml(labels[i] || st)}</span>
      <small>${escapeHtml(st)}</small>
    </div>`).join('');
}
function openCursorGallery() {
  renderCursorGallery();
  $('cursor-gallery-modal').classList.remove('hidden');
}

/* ---------- 动态鼠标皮肤浮层 + 拖曳特效（精灵图 + canvas 逐帧，避免卡顿与静止） ---------- */
const FX_IMG_CACHE = new Map();
const FX_PACK_CACHE = new Map();
const FX = {
  x: -200, y: -200, tx: -999, ty: -999, visible: false, state: '', raf: 0,
  frame: 0, frameAt: 0, drawnKey: '', packId: '', sheets: null,
  lastTrail: 0, lastTrailX: -999, lastTrailY: -999,
};
const FX_POINTER_SEL = 'a, button, summary, label, select, .device-cell, .candidate-btn, .comp-menu-item, .skin-option, .whale-companion, .whale-restore, .tab, .theme-opt, .choice-opt, .cursor-opt, .toggle-opt, .size-opt, .nav-item, .dash-tab, .grad-card, .cursor-preview, .bar-rect, .avatar-opt, .brand-btn, #brand-btn, #settings-btn, .gauge-item, .donut-box';
let SPRITES = { packs: {} };

function fxActive() {
  return !!S.cursorEnabled && !!CURSOR_PACKS.length;
}
function currentFxPack() {
  return CURSOR_PACKS.find((p) => p.id === S.cursorPack) || CURSOR_PACKS[0] || null;
}
function fxPackMeta(pack, st) {
  const meta = (SPRITES.packs && SPRITES.packs[pack.id]) || {};
  return meta[st] || { src: `${pack.dir}/${st}.png`, cols: 1, frames: 1, delays: [0] };
}
function loadFxImage(src) {
  if (!FX_IMG_CACHE.has(src)) {
    FX_IMG_CACHE.set(src, new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('cursor image failed'));
      img.src = src;
    }));
  }
  return FX_IMG_CACHE.get(src);
}
function loadFxPack(pack) {
  if (!pack) return Promise.resolve(null);
  if (FX_PACK_CACHE.has(pack.id)) return Promise.resolve(FX_PACK_CACHE.get(pack.id));
  const states = CURSOR_STATES.length ? CURSOR_STATES : ['default'];
  const task = Promise.all(states.map(async (st) => {
    const info = fxPackMeta(pack, st);
    try {
      const img = await loadFxImage(info.src);
      // 缺元数据时按图片原始尺寸兜底，保证不裁切
      const fw = info.fw || img.naturalWidth || 32;
      const fh = info.fh || img.naturalHeight || 32;
      return [st, { ...info, fw, fh, img }];
    } catch (e) { return null; }
  })).then((list) => {
    const map = {};
    list.forEach((item) => { if (item) map[item[0]] = item[1]; });
    FX_PACK_CACHE.set(pack.id, map);
    return map;
  });
  FX_PACK_CACHE.set(pack.id, task);
  return task;
}
function detectFxState(el) {
  if (document.body.classList.contains('is-busy')) return 'wait';
  const near = (sel) => (el && el.closest ? el.closest(sel) : null);
  if (near('.btn:disabled, .tab:disabled')) return 'not-allowed';
  if (near('textarea')) return 'cell';
  if (near('input, [contenteditable]')) return 'text';
  if (near('.device-cell:active, .btn:active, .btn-primary:active')) return 'grabbing';
  if (near(FX_POINTER_SEL)) return 'pointer';
  if (near('.table-wrap')) return 'move';
  if (near('.device-grid')) return 'alias';
  if (near('.top-bar, .panel-head, .dash-head')) return 'progress';
  if (near('.scanlines, .hint, .legend')) return 'help';
  if (near('.comp-menu')) return 'grab';
  return 'default';
}
function drawFxSheet(canvas, sheet, frame) {
  if (!canvas || !sheet || !sheet.img || !sheet.img.naturalWidth) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const cw = canvas.width, ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);
  const fw = sheet.fw || sheet.img.naturalWidth;
  const fh = sheet.fh || sheet.img.naturalHeight;
  const cols = Math.max(1, sheet.cols || 1);
  const frames = Math.max(1, sheet.frames || 1);
  const f = frames > 1 ? ((frame % frames) + frames) % frames : 0;
  const sx = (f % cols) * fw;
  const sy = Math.floor(f / cols) * fh;
  const scale = Math.min(cw / fw, ch / fh);
  const dw = fw * scale, dh = fh * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sheet.img, sx, sy, fw, fh, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
}
function fxSizePx() {
  return CUR_SIZES.includes(Number(S.cursorSize)) ? Number(S.cursorSize) : 64;
}
function fxDpr() {
  return Math.min(window.devicePixelRatio || 1, 2);
}
function syncCursorFx() {
  const on = fxActive();
  const layer = $('cursor-fx-layer');
  const canvas = $('cursor-fx-canvas');
  document.body.classList.toggle('cursor-fx', on);
  document.body.classList.toggle('cursor-press-fx', !!S.cursorFx);
  if (!layer) return;
  const size = fxSizePx();
  layer.style.setProperty('--fx-size', size + 'px');
  layer.style.setProperty('--fx-trail-size', Math.round(size * 0.72) + 'px');
  if (canvas) {
    const px = Math.round(size * fxDpr());
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px; canvas.height = px;
      FX.drawnKey = '';
    }
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
  }
  FX.state = ''; FX.drawnKey = ''; FX.frame = 0; FX.frameAt = 0;
  const main = $('cursor-fx-main');
  if (main) main.classList.remove('pressed');
  if (!on) {
    layer.classList.add('hidden');
    if (FX.raf) { cancelAnimationFrame(FX.raf); FX.raf = 0; }
    return;
  }
  const pack = currentFxPack();
  if (pack) {
    FX.packId = pack.id;
    const cached = FX_PACK_CACHE.get(pack.id);
    FX.sheets = cached && typeof cached.then !== 'function' ? cached : null;
    loadFxPack(pack).then((map) => {
      if (FX.packId === pack.id) { FX.sheets = map; FX.drawnKey = ''; scheduleFx(); }
    }).catch(() => {});
  }
  if (FX.visible) { layer.classList.remove('hidden'); scheduleFx(); }
  else layer.classList.add('hidden');
}
function scheduleFx() {
  if (!FX.raf && fxActive()) FX.raf = requestAnimationFrame(fxTick);
}
function fxTick(ts) {
  FX.raf = 0;
  if (!fxActive() || !FX.visible) return;
  const main = $('cursor-fx-main'), canvas = $('cursor-fx-canvas');
  if (!main || !canvas) return;
  const pack = currentFxPack();
  if (!pack) return;
  if (FX.packId !== pack.id) {
    FX.packId = pack.id;
    FX.state = ''; FX.drawnKey = ''; FX.frame = 0; FX.frameAt = ts;
    const cached = FX_PACK_CACHE.get(pack.id);
    FX.sheets = cached && typeof cached.then !== 'function' ? cached : null;
    if (!FX.sheets) loadFxPack(pack).then((m) => { if (FX.packId === pack.id) { FX.sheets = m; FX.drawnKey = ''; scheduleFx(); } }).catch(() => {});
  }
  if (FX.tx !== FX.x || FX.ty !== FX.y) {
    main.style.transform = `translate3d(${FX.x}px, ${FX.y}px, 0)`;
    FX.tx = FX.x; FX.ty = FX.y;
  }
  const st = detectFxState(document.elementFromPoint(FX.x, FX.y));
  if (st !== FX.state) {
    FX.state = st; FX.frame = 0; FX.frameAt = ts; FX.drawnKey = '';
  }
  const sheet = FX.sheets && (FX.sheets[st] || FX.sheets.default);
  if (sheet) {
    const frames = Math.max(1, sheet.frames || 1);
    if (frames > 1) {
      if (!FX.frameAt) FX.frameAt = ts;
      const delays = sheet.delays || [];
      let delay = delays[FX.frame % delays.length] || 80;
      if (ts - FX.frameAt > 5000) FX.frameAt = ts; // 长时间不可见后不追帧
      let guard = 0;
      while (ts - FX.frameAt >= delay && guard++ < 240) {
        FX.frameAt += delay;
        FX.frame = (FX.frame + 1) % frames;
        delay = delays[FX.frame % delays.length] || 80;
      }
    }
    const key = `${FX.packId}|${FX.state}|${FX.frame}|${canvas.width}|${canvas.height}`;
    if (key !== FX.drawnKey) {
      FX.drawnKey = key;
      drawFxSheet(canvas, sheet, FX.frame);
    }
  }
  FX.raf = requestAnimationFrame(fxTick);
}
function initCursorFx() {
  const layer = $('cursor-fx-layer'), main = $('cursor-fx-main'),
        trails = $('cursor-fx-trails'), canvas = $('cursor-fx-canvas');
  if (!layer || !main || !trails || !canvas) return;
  function spawnTrail(x, y, sheet) {
    if (!sheet) return;
    const size = Math.round(fxSizePx() * 0.72);
    const c = document.createElement('canvas');
    const px = Math.max(1, Math.round(size * fxDpr()));
    c.width = px; c.height = px;
    c.style.width = size + 'px'; c.style.height = size + 'px';
    drawFxSheet(c, sheet, FX.frame);
    const el = document.createElement('div');
    el.className = 'cursor-fx-trail';
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    el.appendChild(c);
    trails.appendChild(el);
    setTimeout(() => el.remove(), 400);
    while (trails.children.length > 10) trails.firstChild.remove();
  }
  document.addEventListener('mousemove', (e) => {
    FX.x = e.clientX; FX.y = e.clientY; FX.visible = true;
    if (!fxActive()) return;
    layer.classList.remove('hidden');
    if (FX.tx !== FX.x || FX.ty !== FX.y) {
      main.style.transform = `translate3d(${FX.x}px, ${FX.y}px, 0)`;
      FX.tx = FX.x; FX.ty = FX.y;
    }
    scheduleFx();
    if ((e.buttons & 1) && S.dragFx && S.animations && !S.reducedMotion) {
      const now = performance.now();
      if (now - FX.lastTrail > 32 && Math.abs(e.clientX - FX.lastTrailX) + Math.abs(e.clientY - FX.lastTrailY) > 4) {
        FX.lastTrail = now; FX.lastTrailX = e.clientX; FX.lastTrailY = e.clientY;
        const st = FX.state || detectFxState(document.elementFromPoint(FX.x, FX.y));
        const sheet = FX.sheets && (FX.sheets[st] || FX.sheets.default);
        spawnTrail(e.clientX, e.clientY, sheet);
      }
    }
  }, { passive: true });
  document.addEventListener('mousedown', (e) => {
    FX.x = e.clientX; FX.y = e.clientY;
    if (fxActive()) { main.classList.add('pressed'); scheduleFx(); }
  });
  document.addEventListener('mouseup', () => main.classList.remove('pressed'));
  document.addEventListener('mouseleave', () => {
    FX.visible = false; layer.classList.add('hidden'); main.classList.remove('pressed');
  });
  document.addEventListener('mouseenter', (e) => {
    FX.x = e.clientX; FX.y = e.clientY; FX.visible = true;
    FX.frameAt = 0;
    if (fxActive()) {
      layer.classList.remove('hidden');
      if (FX.tx !== FX.x || FX.ty !== FX.y) {
        main.style.transform = `translate3d(${FX.x}px, ${FX.y}px, 0)`;
        FX.tx = FX.x; FX.ty = FX.y;
      }
      scheduleFx();
    }
  });
  window.addEventListener('blur', () => main.classList.remove('pressed'));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && fxActive() && FX.visible) { FX.frameAt = 0; scheduleFx(); }
  });
}

/* ---------- 界面右键菜单同步 ---------- */
function syncPageMenu() {
  const menu = $('page-menu');
  if (!menu) return;
  menu.querySelectorAll('[data-page-toggle]').forEach((el) => {
    const on = !!S[el.dataset.pageToggle];
    el.classList.toggle('off', !on);
    const check = el.querySelector('.check');
    if (check) check.textContent = on ? '✓' : '—';
  });
  const refresh = $('page-menu-refresh');
  if (refresh) refresh.querySelector('span').textContent = t('pageRefresh');
}

/* ---------- 桌宠：动作帧视频（VP9 alpha，整帧完整绘制，统一锚点对齐） ----------
   每个动作是一条 24fps、透明底、整帧的 WebM；切换动作只切视频源/显隐，不重编码不裁切。
   每个动作按自身裁剪框摆放：以「待机动作的包围框左上角」为基准原点，缩放系数统一，
   因此换动作时角色位置与大小完全稳定，不会被画布边缘裁切。 */
const PET_MAX_VIDEOS = 12;
const PET = {
  pets: [], cats: [], cur: null, ready: false,
  videos: new Map(), lru: [],
  actionId: '', mode: 'idle', lastPick: '',
  bag: {}, autoTimer: 0, alphaOk: true, busy: false, dragging: false,
};
const PET_ACTION_CACHE = new Map();
function petCfg(id) { return PET.pets.find((p) => p.id === id) || PET.pets[0] || null; }
function petName(p) { return !p ? '' : CUR_LANG === 'en' ? p.en : CUR_LANG === 'hant' ? p.hant : p.zh; }
function petCat(id) { return PET.cats.find((c) => c.id === id) || { id, zh: id, hant: id, en: id }; }
function petCatName(c) { return !c ? '' : CUR_LANG === 'en' ? c.en : CUR_LANG === 'hant' ? c.hant : c.zh; }
function petActionName(a) { return !a ? '' : CUR_LANG === 'en' ? a.en : CUR_LANG === 'hant' ? a.hant : a.zh; }
function petActs(pet, cat) {
  if (!pet) return [];
  if (!cat || cat === 'all') return pet.actions;
  return pet.actions.filter((a) => a.cat === cat);
}
function petFindAction(pet, id) { return pet ? pet.actions.find((a) => a.id === id) || null : null; }
function petIdleAction(pet) {
  if (!pet) return null;
  return petFindAction(pet, 'idle_idle_breath') || petActs(pet, 'idle')[0] || pet.actions[0] || null;
}
function petRef(pet) {
  const a = (pet && pet.anchor) || { ax: 0, ay: 0, base_w: 1, base_h: 1 };
  return { x: a.ax - a.base_w / 2, y: a.ay - a.base_h, w: a.base_w || 1, h: a.base_h || 1 };
}
function petSizePx(pet) { return SIZE_PX[S.charSize] || SIZE_PX.medium; }
function petZoom(pet = PET.cur) { return pet ? petSizePx(pet) / petRef(pet).w : 1; }

/* 洗牌袋：每个分类各自洗牌抽取，整袋抽完才重洗 → 保证所有动作都会轮到、不长期重复 */
function petShuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function petBagPick(cat, exclude) {
  const pool = petActs(PET.cur, cat).filter((a) => a.id !== exclude);
  if (!pool.length) return null;
  let bag = Array.isArray(PET.bag[cat]) ? PET.bag[cat] : [];
  bag = bag.filter((id) => pool.some((a) => a.id === id) && id !== exclude);
  if (!bag.length) {
    bag = petShuffle(pool.map((a) => a.id));
    if (bag.length > 1 && bag[0] === exclude) bag.push(bag.shift());
  }
  const id = bag.shift();
  PET.bag[cat] = bag;
  return petFindAction(PET.cur, id);
}

/* ---------- 视频元素与摆放 ---------- */
function petPlace(rec) {
  const pet = PET.cur;
  if (!pet || !rec) return;
  const ref = petRef(pet), z = petZoom(pet), a = rec.act, el = rec.el;
  el.style.left = ((a.box[0] - ref.x) * z).toFixed(2) + 'px';
  el.style.top = ((a.box[1] - ref.y) * z).toFixed(2) + 'px';
  el.style.width = (a.box[2] * z).toFixed(2) + 'px';
  el.style.height = (a.box[3] * z).toFixed(2) + 'px';
}
function petLayout() {
  const pet = PET.cur;
  if (!pet) return;
  const ref = petRef(pet), z = petZoom(pet);
  const w = Math.round(ref.w * z), h = Math.round(ref.h * z);
  const stage = $('whale-stage'), whale = $('whale');
  if (stage) { stage.style.width = w + 'px'; stage.style.height = h + 'px'; }
  if (whale) whale.style.width = w + 'px';
  document.documentElement.style.setProperty('--whale-width', w + 'px');
  PET.videos.forEach((rec) => petPlace(rec));
  petPlaceStill();
}
function petTrimVideos() {
  while (PET.lru.length > PET_MAX_VIDEOS) {
    const id = PET.lru.find((x) => x !== PET.actionId);
    if (!id) break;
    PET.lru = PET.lru.filter((x) => x !== id);
    const rec = PET.videos.get(id);
    if (rec) {
      try { rec.el.pause(); rec.el.removeAttribute('src'); rec.el.load(); } catch (e) { /* 忽略 */ }
      rec.el.remove();
      PET.videos.delete(id);
    }
  }
}
function petVideoRec(act) {
  let rec = PET.videos.get(act.id);
  if (rec) {
    PET.lru = PET.lru.filter((x) => x !== act.id);
    PET.lru.push(act.id);
    return rec;
  }
  const el = document.createElement('video');
  el.className = 'pet-video';
  el.muted = true; el.defaultMuted = true; el.loop = true; el.playsInline = true;
  el.setAttribute('muted', ''); el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', '');
  el.setAttribute('disablepictureinpicture', '');
  el.preload = 'auto'; el.draggable = false;
  el.poster = '/static/assets/' + act.po;
  el.src = '/static/assets/' + act.v;
  el.addEventListener('error', () => {
    // 单个动作加载失败时才回退到高清 poster 静帧；其他动作照常逐帧播放
    if (PET.actionId === act.id) { petPauseAll(); petShowStill(act); }
  });
  el.addEventListener('loadeddata', () => {
    if (PET.actionId === act.id) petReveal(rec);
  });
  const stage = $('pet-stage');
  if (stage) stage.appendChild(el);
  rec = { el, act };
  PET.videos.set(act.id, rec);
  PET.lru.push(act.id);
  petTrimVideos();
  return rec;
}
function petClearVideos() {
  PET.videos.forEach((rec) => {
    try { rec.el.pause(); rec.el.removeAttribute('src'); rec.el.load(); } catch (e) { /* 忽略 */ }
    rec.el.remove();
  });
  PET.videos.clear();
  PET.lru = [];
  PET.actionId = '';
  const box = $('pet-stage');
  if (box) box.innerHTML = '';
}
function petPauseAll() {
  PET.videos.forEach((rec) => { if (!rec.el.paused) rec.el.pause(); });
}
function petStillFor(act) {
  const pet = PET.cur;
  const img = $('pet-still');
  if (!pet || !img || !act) return;
  const ref = petRef(pet), z = petZoom(pet);
  img.style.left = ((act.box[0] - ref.x) * z).toFixed(2) + 'px';
  img.style.top = ((act.box[1] - ref.y) * z).toFixed(2) + 'px';
  img.style.width = (act.box[2] * z).toFixed(2) + 'px';
  img.style.height = (act.box[3] * z).toFixed(2) + 'px';
  const url = '/static/assets/' + act.po;
  if (img.getAttribute('src') !== url) img.src = url;
}
function petPlaceStill(act) {
  const pet = PET.cur;
  if (!pet) return;
  const a = act || petFindAction(pet, PET.actionId) || petIdleAction(pet);
  if (a) petStillFor(a);
}
function petShowStill(act) {
  const pet = PET.cur;
  if (!pet) return;
  const a = act || petFindAction(pet, PET.actionId) || petIdleAction(pet);
  if (!a) return;
  petStillFor(a);
  const img = $('pet-still');
  if (img) img.classList.add('show');
  petLayerOk = '';
  PET.videos.forEach((rec) => { rec.el.classList.remove('show'); if (!rec.el.paused) rec.el.pause(); });
}
function petHideStill() {
  const img = $('pet-still');
  if (img) img.classList.remove('show');
}
function petSyncFallback() {
  const pet = PET.cur;
  const act = pet ? petFindAction(pet, PET.actionId) : null;
  if (act) petShowStill(act);
}

/* ---------- 播放与调度 ---------- */
/* 只显示当前动作的视频，隐藏并暂停其它视频；视频一就绪就立刻替换掉静帧 */
function petReveal(rec) {
  if (!rec || PET.actionId !== rec.act.id) return;
  PET.videos.forEach((r) => {
    if (r !== rec) { r.el.classList.remove('show'); if (!r.el.paused) r.el.pause(); }
  });
  rec.el.classList.add('show');
  petHideStill();
  petLayerOk = rec.act.id;
}
let petLayerOk = '';
function petPlay(actionId, opts = {}) {
  const pet = PET.cur;
  if (!pet) return;
  const act = petFindAction(pet, actionId);
  if (!act) return;
  const mode = opts.mode || 'manual';
  const loop = opts.loop !== false;
  const restart = opts.restart !== false;
  const prevId = PET.actionId;
  const hadVisible = PET.videos.has(prevId) && PET.videos.get(prevId).el.classList.contains('show');
  PET.actionId = act.id;
  PET.mode = mode;
  const rec = petVideoRec(act);
  petPlace(rec);
  const el = rec.el;
  el.loop = loop;
  el.onended = loop ? null : () => { if (PET.actionId === act.id && PET.mode === mode) petAfterOnce(); };
  if (restart) { try { el.currentTime = 0; } catch (e) { /* 忽略 */ } }
  const pr = el.play();
  if (pr && pr.catch) pr.catch(() => {});
  if (el.readyState >= 2 && !el.seeking) {
    petReveal(rec);
  } else {
    // 等这一帧真正可播（首次加载的 loadeddata / 复用视频 seek 后的 canplay 或 seeked）再切换，
    // 中途保留上一个动作的画面或高清 poster，全程不闪空白、不出现模糊静帧
    const onReady = () => {
      el.removeEventListener('loadeddata', onReady);
      el.removeEventListener('canplay', onReady);
      el.removeEventListener('seeked', onReady);
      if (PET.actionId === act.id && PET.videos.get(act.id) === rec) petReveal(rec);
    };
    el.addEventListener('loadeddata', onReady);
    el.addEventListener('canplay', onReady);
    el.addEventListener('seeked', onReady);
    if (hadVisible && prevId && prevId !== act.id) {
      const prev = PET.videos.get(prevId);
      if (prev) petPlace(prev);
    } else {
      petStillFor(act);
      const st = $('pet-still');
      if (st) st.classList.add('show');
    }
    clearTimeout(petPlay._t);
    petPlay._t = setTimeout(() => {
      if (PET.actionId === act.id && !el.classList.contains('show') && petLayerOk !== act.id) {
        if (el.readyState >= 2) petReveal(rec); else petShowStill(act);
      }
    }, 1600);
  }
  syncPetUI();
  syncActionList();
}
function petAfterOnce() {
  if (PET.mode === 'drag') return;
  petGoIdle();
}
function petGoIdle() {
  const pet = PET.cur;
  if (!pet) return;
  clearTimeout(PET.autoTimer);
  const act = petBagPick('idle', PET.lastPick) || petIdleAction(pet);
  if (!act) return;
  PET.lastPick = act.id;
  petPlay(act.id, { mode: 'idle', loop: true });
  petScheduleAuto();
}
function petScheduleAuto() {
  clearTimeout(PET.autoTimer);
  if (!S.charAutoAction || PET.mode !== 'idle' || !PET.cur || S.hidden) return;
  const wait = 8000 + Math.random() * 10000; // 每 8–18 秒随机换一个动作
  PET.autoTimer = setTimeout(() => {
    if (PET.mode !== 'idle' || !S.charAutoAction || S.hidden || PET.dragging) return;
    petAutoPlay();
  }, wait);
}
/* 随机自动播放：一开始就随机待机动作，之后每隔 8–18 秒在待机/玩耍/小动作/移动/点击回应/转向/换装间随机切换；全部走洗牌袋 */
function petAutoPlay() {
  const pet = PET.cur;
  if (!pet) return;
  const cats = ['idle', 'idle', 'idle', 'play', 'play', 'play', 'small', 'small', 'small', 'move', 'move', 'click', 'turn', 'outfit'];
  let act = null;
  for (let i = 0; i < 6 && !act; i++) {
    const cat = cats[Math.floor(Math.random() * cats.length)];
    if (!petActs(pet, cat).length) continue;
    act = petBagPick(cat, PET.lastPick);
  }
  if (!act) act = petBagPick('idle', PET.lastPick) || petBagPick('small', PET.lastPick) || petBagPick('play', PET.lastPick);
  if (!act) { petScheduleAuto(); return; }
  PET.lastPick = act.id;
  if (act.cat === 'idle') {
    // 待机类动作循环播放，等到下一次自动切换；保持 idle 状态以便继续排程
    petPlay(act.id, { mode: 'idle', loop: true });
    petScheduleAuto();
  } else {
    petPlay(act.id, { mode: 'auto', loop: false });
  }
}
function petClick() {
  const pet = PET.cur;
  if (!pet || PET.dragging) return;
  const act = petBagPick('click', PET.lastPick) || petActs(pet, 'click')[0] || petIdleAction(pet);
  if (!act) return;
  PET.lastPick = act.id;
  petPlay(act.id, { mode: 'click', loop: false });
}
/* 悬停打招呼：冒一句随机问候（不打断当前动作） */
function petGreet(force) {
  if (!PET.cur || S.hidden || !S.bubble) return;
  const now = Date.now();
  if (!force && now - (PET.lastGreet || 0) < 7000) return;
  PET.lastGreet = now;
  const lines = HOVER_LINES[CUR_LANG] || HOVER_LINES.zh;
  showBubble(lines[Math.floor(Math.random() * lines.length)], 3000);
}
/* 投喂：从玩耍/小动作洗牌袋抽一个表演一次，冒爱心和感谢气泡 */
function petFeed() {
  const pet = PET.cur;
  if (!pet || PET.dragging) return;
  const act = petBagPick('play', PET.lastPick) || petBagPick('small', PET.lastPick) || petBagPick('click', PET.lastPick) || petIdleAction(pet);
  if (!act) return;
  PET.lastPick = act.id;
  petPlay(act.id, { mode: 'feed', loop: false });
  const lines = FEED_LINES[CUR_LANG] || FEED_LINES.zh;
  showBubble(lines[Math.floor(Math.random() * lines.length)], 2800);
  petHearts();
}
function petHearts() {
  const body = $('whale-body') || $('whale');
  if (!body) return;
  for (let i = 0; i < 5; i++) {
    const h = document.createElement('span');
    h.className = 'pet-heart';
    h.textContent = ['💗', '💖', '💕', '✨', '💗'][i % 5];
    h.style.setProperty('--dx', (Math.random() * 44 - 22).toFixed(0) + 'px');
    h.style.left = (34 + Math.random() * 32).toFixed(1) + '%';
    h.style.animationDelay = (i * 90) + 'ms';
    body.appendChild(h);
    setTimeout(() => h.remove(), 1500);
  }
}
function petRandom() {
  if (!PET.cur) return;
  petAutoPlay();
}
function petTurn() {
  const pet = PET.cur;
  if (!pet) return;
  const act = petBagPick('turn', PET.lastPick) || petBagPick('outfit', PET.lastPick) || petBagPick('click', PET.lastPick);
  if (!act) return;
  PET.lastPick = act.id;
  petPlay(act.id, { mode: 'manual', loop: false });
}
function petWorkStart() {
  const pet = PET.cur;
  if (!S.petWork || !pet || PET.dragging) return;
  const act = petBagPick('work', PET.lastPick) || petActs(pet, 'work')[0];
  if (!act) return;
  clearTimeout(PET.autoTimer);
  PET.lastPick = act.id;
  petPlay(act.id, { mode: 'work', loop: true });
}
function petWorkEnd() {
  if (PET.mode === 'work') petGoIdle();
}
function petDragStart() {
  const pet = PET.cur;
  if (!pet) return;
  PET.dragging = true;
  clearTimeout(PET.autoTimer);
  const act = petActs(pet, 'drag')[0];
  if (act) petPlay(act.id, { mode: 'drag', loop: true });
}
function petDragEnd() {
  if (!PET.dragging) return;
  PET.dragging = false;
  if (PET.mode === 'drag') petGoIdle();
}
function petWatchBusy() {
  const obs = new MutationObserver(() => {
    const busy = document.body.classList.contains('is-busy');
    if (busy === PET.busy) return;
    PET.busy = busy;
    if (busy) petWorkStart(); else petWorkEnd();
  });
  obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
}
/* 兼容旧接口（供外部/测试调用） */
function charPlay(id) { petPlay(id, { mode: 'manual', loop: false }); }
function charPickAction() { petRandom(); }
function charToIdle() { petGoIdle(); }
function charLive() { return !!PET.cur && !S.hidden; }
function syncCharAnim() {
  const body = $('whale-body');
  if (body) body.classList.toggle('live', true);
  petLayout();
  if (!PET.cur) return;
  if (S.hidden) { petPauseAll(); clearTimeout(PET.autoTimer); return; }
  // 桌宠永远逐帧动态：不因任何开关、减少动效或特效设置而静止（隐藏页面时仅暂停，回来立即继续）
  if (!PET.actionId) { petGoIdle(); return; }
  const act = petFindAction(PET.cur, PET.actionId) || petIdleAction(PET.cur);
  const rec = act ? PET.videos.get(act.id) : null;
  if (rec && rec.el.readyState >= 2) {
    petReveal(rec);
    const pr = rec.el.play();
    if (pr && pr.catch) pr.catch(() => {});
    if (PET.mode === 'idle') petScheduleAuto();
  } else if (act) {
    petPlay(act.id, { mode: PET.mode, loop: true, restart: false });
  }
  syncPetUI();
  syncActionList();
}
function setSkin(id) {
  const pet = petCfg(id);
  if (!pet) return;
  const first = !PET.cur;
  const changed = !PET.cur || PET.cur.id !== pet.id;
  if (changed) petClearVideos();
  PET.cur = pet;
  S.charSkin = pet.id;
  saveS();
  PET.bag = {}; PET.lastPick = '';
  const nameEl = $('whale-name');
  if (nameEl) nameEl.textContent = petName(pet);
  petLayout();
  if (changed && !first) {
    const intro = petActs(pet, 'outfit')[0] || petActs(pet, 'turn')[0] || petActs(pet, 'click')[0];
    if (intro) petPlay(intro.id, { mode: 'intro', loop: false });
    else petGoIdle();
  } else {
    petGoIdle();
  }
  syncSkinList();
  syncPetUI();
  syncActionList();
  renderActionCats();
}
function renderSkinList() {
  const box = $('skin-list');
  if (!box) return;
  box.innerHTML = PET.pets.map((p) => `
    <button type="button" class="skin-option ${PET.cur && PET.cur.id === p.id ? 'active' : ''}" data-skin="${p.id}" title="${escapeHtml(petName(p))}">
      <img src="/static/assets/${p.avatar || p.skin}" alt="${escapeHtml(petName(p))}" loading="lazy" />
      <div>${escapeHtml(petName(p))}</div>
    </button>`).join('');
  box.querySelectorAll('.skin-option').forEach((el) => {
    el.onclick = () => { setSkin(el.dataset.skin); hideMenu(); };
  });
}
function syncSkinList() {
  document.querySelectorAll('#skin-list .skin-option').forEach((el) => {
    el.classList.toggle('active', !!PET.cur && el.dataset.skin === PET.cur.id);
  });
  document.querySelectorAll('#pet-pack-grid .pet-opt').forEach((el) => {
    el.classList.toggle('active', !!PET.cur && el.dataset.value === PET.cur.id);
  });
}
function renderSizeOptions() {
  const labels = { small: t('sizeSmall'), medium: t('sizeMedium'), large: t('sizeLarge') };
  $('size-options').innerHTML = Object.entries(labels).map(([k, v]) =>
    `<button type="button" class="size-opt ${S.charSize === k ? 'active' : ''}" data-size="${k}">${v}</button>`).join('');
  $('size-options').querySelectorAll('.size-opt').forEach((el) => {
    el.onclick = () => {
      S.charSize = el.dataset.size; saveS(); applySettings();
      renderSizeOptions(); hideMenu();
    };
  });
}

/* ---------- 右键菜单 / 动作面板 ---------- */
let actionPanelCat = 'all';
function renderActionCats() {
  const box = $('action-cats');
  if (!box) return;
  const pet = PET.cur;
  if (!pet) { box.innerHTML = ''; return; }
  const list = [['all', t('actionCatAll'), pet.actions.length]].concat(
    PET.cats.map((c) => [c.id, petCatName(c), petActs(pet, c.id).length]).filter((x) => x[2] > 0));
  if (!list.some((x) => x[0] === actionPanelCat)) actionPanelCat = 'all';
  box.innerHTML = list.map(([id, name, n]) =>
    `<button type="button" class="action-cat ${actionPanelCat === id ? 'active' : ''}" data-cat="${id}">${escapeHtml(name)}<b>${n}</b></button>`).join('');
  box.querySelectorAll('.action-cat').forEach((el) => {
    el.onclick = () => {
      actionPanelCat = el.dataset.cat;
      renderActionCats(); renderActionList();
      positionMenu(lastMenuPos.x, lastMenuPos.y);
    };
  });
}
function renderActionList() {
  const box = $('action-list');
  if (!box) return;
  const pet = PET.cur;
  if (!pet) { box.innerHTML = ''; return; }
  const acts = petActs(pet, actionPanelCat);
  box.innerHTML = acts.map((a) => `
    <button type="button" class="action-opt ${PET.actionId === a.id ? 'active' : ''}" data-action="${a.id}" title="${escapeHtml(petActionName(a))} · ${a.dur}s">
      ${escapeHtml(petActionName(a))}
    </button>`).join('') || `<div class="action-empty">${escapeHtml(t('petGalleryEmpty'))}</div>`;
  box.querySelectorAll('[data-action]').forEach((el) => {
    el.onclick = () => {
      const act = petFindAction(PET.cur, el.dataset.action);
      const isIdle = !!(act && act.cat === 'idle');
      petPlay(el.dataset.action, { mode: isIdle ? 'idle' : 'manual', loop: isIdle });
      if (isIdle) petScheduleAuto();
      syncActionList();
    };
  });
}
function syncActionList() {
  const box = $('action-list');
  if (box) {
    box.querySelectorAll('[data-action]').forEach((el) => {
      el.classList.toggle('active', el.dataset.action === PET.actionId);
    });
  }
  const cards = document.querySelectorAll('#pet-gallery-grid .pet-card');
  cards.forEach((el) => {
    const on = el.dataset.pact === PET.actionId;
    el.classList.toggle('active', on);
  });
}
const MENU_TO_SETTING = { cursor: 'cursorEnabled', bubble: 'bubble', fixed: 'movable' };
function syncPetUI() {
  const pet = PET.cur;
  const act = pet ? petFindAction(pet, PET.actionId) : null;
  const av = $('menu-action-val');
  if (av) av.textContent = act ? petCatName(petCat(act.cat)) : '';
  const sv = $('menu-size-val');
  if (sv) sv.textContent = t('size' + S.charSize.charAt(0).toUpperCase() + S.charSize.slice(1));
  syncActionList();
}
function syncMenu() {
  document.querySelectorAll('#comp-menu [data-toggle]').forEach((el) => {
    const key = el.dataset.toggle;
    const on = key === 'fixed' ? !S.movable : !!S[MENU_TO_SETTING[key] || key];
    el.classList.toggle('off', !on);
    const check = el.querySelector('.check');
    if (check) check.textContent = on ? '✓' : '—';
  });
  syncPetUI();
}
function positionMenu(x, y) {
  const m = $('comp-menu');
  const h = m.offsetHeight || 340;
  m.style.left = Math.max(6, Math.min(x, window.innerWidth - 248)) + 'px';
  m.style.top = Math.max(6, Math.min(y, window.innerHeight - h - 8)) + 'px';
}
function showMenu(x, y) {
  lastMenuPos = { x, y };
  $('comp-menu').classList.remove('hidden');
  $('skin-panel').classList.add('hidden');
  $('size-panel').classList.add('hidden');
  $('action-panel').classList.add('hidden');
  syncMenu();
  positionMenu(x, y);
}
function hideMenu() {
  $('comp-menu').classList.add('hidden');
  $('skin-panel').classList.add('hidden');
  $('size-panel').classList.add('hidden');
  $('action-panel').classList.add('hidden');
}
function setHidden(v) { S.hidden = !!v; saveS(); applySettings(); hideMenu(); }

/* ---------- 桌宠动作图鉴：按分类展示当前桌宠的全部动作（悬停播放预览，点击让它当场表演） ---------- */
const PETG = { cat: 'all' };
function renderPetGallery() {
  const pet = PET.cur;
  const catBox = $('pet-gallery-cats'), grid = $('pet-gallery-grid'), hint = $('pet-gallery-hint');
  if (!pet || !grid) return;
  const cats = [['all', t('actionCatAll'), pet.actions.length]].concat(
    PET.cats.map((c) => [c.id, petCatName(c), petActs(pet, c.id).length]).filter((x) => x[2] > 0));
  if (!cats.some((x) => x[0] === PETG.cat)) PETG.cat = 'all';
  catBox.innerHTML = cats.map(([id, name, n]) =>
    `<button type="button" class="action-cat ${PETG.cat === id ? 'active' : ''}" data-gcat="${id}">${escapeHtml(name)}<b>${n}</b></button>`).join('');
  catBox.querySelectorAll('[data-gcat]').forEach((el) => {
    el.onclick = () => { PETG.cat = el.dataset.gcat; renderPetGallery(); };
  });
  const acts = petActs(pet, PETG.cat);
  hint.textContent = `${petName(pet)} · ${acts.length} · ${t('petGalleryHint')}`;
  grid.innerHTML = acts.map((a) => `
    <button type="button" class="pet-card ${PET.actionId === a.id ? 'active' : ''}" data-pact="${a.id}">
      <span class="pet-card-badge">${escapeHtml(petCatName(petCat(a.cat)))}</span>
      ${PET.actionId === a.id ? `<span class="pet-card-now">${escapeHtml(t('petGalleryNow'))}</span>` : ''}
      <div class="pet-card-box">
        <img src="/static/assets/${a.po}" alt="${escapeHtml(petActionName(a))}" loading="lazy" />
        <video muted loop playsinline preload="none" poster="/static/assets/${a.po}" data-src="/static/assets/${a.pv}"></video>
      </div>
      <span class="pet-card-name">${escapeHtml(petActionName(a))}</span>
      <span class="pet-card-meta">${Number(a.dur).toFixed(1)}s · ${a.frames}f</span>
    </button>`).join('') || `<div class="pet-gallery-empty">${escapeHtml(t('petGalleryEmpty'))}</div>`;
  grid.querySelectorAll('.pet-card').forEach((card) => {
    const v = card.querySelector('video');
    if (!v) return;
    const play = () => {
      card._wantPlay = true;
      if (!v.getAttribute('src')) v.src = v.dataset.src;
      const pr = v.play();
      if (pr && pr.catch) pr.catch(() => {});
    };
    const stop = () => {
      card._wantPlay = false;
          v.pause();
      card.classList.remove('playing');
    };
    v.addEventListener('playing', () => { if (card._wantPlay) card.classList.add('playing'); });
    v.addEventListener('pause', () => card.classList.remove('playing'));
    v.addEventListener('ended', () => card.classList.remove('playing'));
    card.addEventListener('mouseenter', play);
    card.addEventListener('mouseleave', stop);
    card.addEventListener('focus', play);
    card.addEventListener('blur', stop);
    card.onclick = () => {
      const act = petFindAction(pet, card.dataset.pact);
      const isIdle = !!(act && act.cat === 'idle');
      petPlay(card.dataset.pact, { mode: isIdle ? 'idle' : 'manual', loop: isIdle });
      if (isIdle) petScheduleAuto();
      if (act) toast(t('toastPetAction') + petActionName(act));
      grid.querySelectorAll('.pet-card').forEach((c) => c.classList.toggle('active', c === card));
    };
  });
}
function openPetGallery() {
  PETG.cat = actionPanelCat || 'all';
  $('pet-gallery-modal').classList.remove('hidden');
  renderPetGallery();
}
function closePetGallery() {
  $('pet-gallery-modal').classList.add('hidden');
  document.querySelectorAll('#pet-gallery-grid .pet-card').forEach((c) => {
    c._wantPlay = false;
    c.classList.remove('playing');
    const v = c.querySelector('video');
    if (v) v.pause();
  });
}

/* ---------- 设置面板：只构建一次 DOM，点击只同步状态（不重建节点） ---------- */
function themeLabel(th) { return CUR_LANG === 'en' ? th.en : CUR_LANG === 'hant' ? th.hant : th.name; }
function buildSettingsUI() {
  $('theme-grid').innerHTML = THEMES.map((th) => `
    <button type="button" class="theme-opt" data-setting="theme" data-value="${th.id}">
      <span class="theme-swatch" style="background:${th.swatch};color:${th.fg}">A</span>
      <span class="theme-name">${themeLabel(th)}</span>
    </button>`).join('');
  $('lang-row').innerHTML = [['zh', t('langZh')], ['zh-Hant', t('langHant')], ['en', t('langEn')]].map(([k, label]) =>
    `<button type="button" class="choice-opt" data-setting="lang" data-value="${k}">${label}</button>`).join('');
  $('cursor-pack-grid').innerHTML = CURSOR_PACKS.map((p) => `
    <button type="button" class="cursor-opt" data-setting="cursorPack" data-value="${p.id}" title="${escapeHtml(localizeName(p.name))}">
      <img src="${p.dir}/default.png" alt="${escapeHtml(localizeName(p.name))}" loading="lazy" />
      <div>${escapeHtml(localizeName(p.name))}</div>
    </button>`).join('');
  $('cursor-size-row').innerHTML = CUR_SIZES.map((v) => {
    const label = v === 48 ? t('sizeSmall') : v === 64 ? t('sizeMedium') : t('sizeLarge');
    return `<button type="button" class="choice-opt" data-setting="cursorSize" data-value="${v}">${label} ${v}px</button>`;
  }).join('');
  const petGrid = $('pet-pack-grid');
  if (petGrid) {
    petGrid.innerHTML = PET.pets.map((p) => `
      <button type="button" class="pet-opt ${PET.cur && PET.cur.id === p.id ? 'active' : ''}" data-setting="charSkin" data-value="${p.id}" title="${escapeHtml(petName(p))}">
        <img src="/static/assets/${p.avatar || p.skin}" alt="${escapeHtml(petName(p))}" loading="lazy" />
        <div>${escapeHtml(petName(p))}</div>
      </button>`).join('');
  }
  const petRuleBox = $('pet-rule');
  if (petRuleBox) petRuleBox.innerHTML = `<b>${escapeHtml(t('petRuleTitle'))}</b>${CUR_LANG === 'zh' || CUR_LANG === 'hant' ? '：' : ': '}${escapeHtml(t('petRule'))}`;
  $('char-size-row').innerHTML = ['small', 'medium', 'large'].map((k) => {
    const label = k === 'small' ? t('sizeSmall') : k === 'medium' ? t('sizeMedium') : t('sizeLarge');
    return `<button type="button" class="choice-opt" data-setting="charSize" data-value="${k}">${label}</button>`;
  }).join('');
  const renderToggles = (container, items) => {
    container.innerHTML = items.map(([key, labelKey]) =>
      `<button type="button" class="toggle-opt" data-setting="toggle" data-key="${key}">
        <span data-i18n="${labelKey}">${t(labelKey)}</span><span class="switch">—</span>
      </button>`).join('');
  };
  renderToggles($('companion-toggles'), COMP_TOGGLES);
  renderToggles($('extra-toggles'), EXTRA_TOGGLES);
  renderToggles($('cursor-fx-toggles'), CURSOR_FX_TOGGLES);
  uiCache.clear();
  syncSettingsUI();
}
let settingsI18nLang = '';
const uiCache = new Map();
function qsa(selector) {
  let list = uiCache.get(selector);
  if (!list || !list.length || !document.contains(list[0])) {
    list = Array.from(document.querySelectorAll(selector));
    uiCache.set(selector, list);
  }
  return list;
}
function syncSettingsUI() {
  const mark = (selector, attr, val) => {
    qsa(selector).forEach((el) => el.classList.toggle('active', el.dataset[attr] === String(val)));
  };
  mark('#theme-grid [data-setting="theme"]', 'value', S.theme);
  mark('#lang-row [data-setting="lang"]', 'value', S.lang);
  mark('#cursor-pack-grid [data-setting="cursorPack"]', 'value', S.cursorPack);
  mark('#cursor-size-row [data-setting="cursorSize"]', 'value', Number(S.cursorSize));
  mark('#char-size-row [data-setting="charSize"]', 'value', S.charSize);
  mark('#pet-pack-grid [data-setting="charSkin"]', 'value', S.charSkin);
  qsa('#settings-modal [data-setting="toggle"]').forEach((el) => {
    const on = !!S[el.dataset.key];
    el.classList.toggle('on', on);
    const sw = el.querySelector('.switch');
    if (sw) sw.textContent = on ? '✓' : '—';
  });
  qsa('#theme-grid .theme-name').forEach((el) => {
    const th = THEMES.find((x) => x.id === el.closest('[data-theme]')?.dataset.value);
    if (th) el.textContent = themeLabel(th);
  });
  if (settingsI18nLang !== CUR_LANG) {
    settingsI18nLang = CUR_LANG;
    qsa('#settings-modal [data-i18n]').forEach((el) => {
      const txt = t(el.dataset.i18n);
      if (typeof txt === 'string' && !el.children.length) el.textContent = txt;
    });
    qsa('#lang-row [data-setting="lang"]').forEach((el) => {
      const label = { zh: t('langZh'), 'zh-Hant': t('langHant'), en: t('langEn') }[el.dataset.value];
      if (label) el.textContent = label;
    });
    qsa('#cursor-size-row [data-setting="cursorSize"]').forEach((el) => {
      const v = Number(el.dataset.value);
      el.textContent = `${v === 48 ? t('sizeSmall') : v === 64 ? t('sizeMedium') : t('sizeLarge')} ${v}px`;
    });
    qsa('#char-size-row [data-setting="charSize"]').forEach((el) => {
      const k = el.dataset.value;
      el.textContent = k === 'small' ? t('sizeSmall') : k === 'medium' ? t('sizeMedium') : t('sizeLarge');
    });
  }
  updateCursorPreview();
}
function showBubble(text, duration = 3600) {
  if (!S.bubble) return;
  const whale = $('whale');
  $('whale-bubble').textContent = text || (BUBBLE_LINES[CUR_LANG] || BUBBLE_LINES.zh)[Math.floor(Math.random() * BUBBLE_LINES.zh.length)];
  whale.classList.add('bubble-on');
  clearTimeout(whale._bubbleTimer);
  whale._bubbleTimer = setTimeout(() => whale.classList.remove('bubble-on'), duration);
}
function handleSettingClick(e) {
  const opt = e.target.closest('[data-setting]');
  if (!opt) return;
  try {
    const kind = opt.dataset.setting;
    if (kind === 'toggle') {
      const key = opt.dataset.key;
      S[key] = !S[key];
      saveS(); applySettings();
      if (key === 'bubble' && S.bubble) showBubble(t('toastBubbleOn'), 2800);
      if (key === 'cursorEnabled') toast(S.cursorEnabled ? t('toastCursorOn') : t('toastCursorOff'));
      if (key === 'cursorFx') toast(S.cursorFx ? t('toastCursorFxOn') : t('toastCursorFxOff'));
      if (key === 'dragFx') toast(S.dragFx ? t('toastDragFxOn') : t('toastDragFxOff'));
    } else if (kind === 'cursorPack') {
      S.cursorPack = opt.dataset.value;
      saveS(); applySettings();
      const p = CURSOR_PACKS.find((x) => x.id === S.cursorPack);
      toast(t('toastCursorSwitched') + (p ? localizeName(p.name) : S.cursorPack));
    } else if (kind === 'charSkin') {
      setSkin(opt.dataset.value);
      toast(t('toastPetSwitched') + petName(petCfg(opt.dataset.value)));
    } else {
      S[kind] = kind === 'cursorSize' ? Number(opt.dataset.value) : opt.dataset.value;
      saveS(); applySettings();
      if (kind === 'charSize') renderSizeOptions();
    }
  } catch (err) {
    toast(t('toastSettingFailed') + err.message, 'err');
  }
}
function initSettings() {
  $('settings-btn').onclick = () => $('settings-modal').classList.remove('hidden');
  $('settings-close').onclick = () => $('settings-modal').classList.add('hidden');
  $('settings-modal').addEventListener('click', (e) => {
    if (e.target === $('settings-modal')) { $('settings-modal').classList.add('hidden'); return; }
    if (e.target.closest('#cursor-gallery-btn')) { openCursorGallery(); return; }
    if (e.target.closest('#pet-gallery-btn')) { $('settings-modal').classList.add('hidden'); openPetGallery(); return; }
    handleSettingClick(e);
  });
  $('pet-gallery-close').onclick = closePetGallery;
  $('pet-gallery-modal').addEventListener('click', (e) => {
    if (e.target === $('pet-gallery-modal')) closePetGallery();
  });
  $('pet-gallery-modal').addEventListener('mouseleave', () => {
    document.querySelectorAll('#pet-gallery-grid video').forEach((v) => v.pause());
  });
  $('cursor-gallery-close').onclick = () => $('cursor-gallery-modal').classList.add('hidden');
  $('cursor-gallery-modal').addEventListener('click', (e) => {
    if (e.target === $('cursor-gallery-modal')) $('cursor-gallery-modal').classList.add('hidden');
  });
  $('settings-reset').onclick = () => {
    try {
      S = { ...SETTINGS_DEFAULT };
      saveS(); applySettings(); setSkin('deepseek'); renderSizeOptions();
      toast(t('toastSettingsReset'));
    } catch (err) { toast(t('toastResetFailed') + err.message, 'err'); }
  };
}

/* ---------- 桌宠交互：右键菜单 / 拖动固定 / 点击互动 / 动作调度 ---------- */
function petRefreshI18n() {
  if (PET.cur) {
    const nm = $('whale-name');
    if (nm) nm.textContent = petName(PET.cur);
  }
  renderSkinList();
  renderActionCats();
  renderActionList();
  syncMenu();
  const rule = $('pet-rule');
  if (rule) rule.innerHTML = `<b>${escapeHtml(t('petRuleTitle'))}</b>${CUR_LANG === 'zh' || CUR_LANG === 'hant' ? '：' : ': '}${escapeHtml(t('petRule'))}`;
  if (!$('pet-gallery-modal').classList.contains('hidden')) renderPetGallery();
}
function initCompanion() {
  const menu = $('comp-menu');
  $('whale').addEventListener('contextmenu', (e) => {
    e.preventDefault();
    showMenu(e.clientX, e.clientY);
  });
  document.addEventListener('click', (e) => {
    // 点击分类/动作会重建面板 DOM，e.target 可能已脱离文档，用事件路径判断是否仍在菜单内
    const path = (e.composedPath && e.composedPath()) || [];
    const inside = path.some((el) => el === menu || (el && el.id === 'whale'));
    if (!inside) hideMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideMenu();
      $('page-menu').classList.add('hidden');
      $('settings-modal').classList.add('hidden');
      $('cursor-gallery-modal').classList.add('hidden');
      closePetGallery();
      $('profile-modal').classList.add('hidden');
    }
    if (e.altKey && e.key.toLowerCase() === 'w') { e.preventDefault(); setHidden(!S.hidden); }
  });

  $('menu-skins-toggle').onclick = () => {
    const panel = $('skin-panel');
    const show = panel.classList.contains('hidden');
    $('size-panel').classList.add('hidden');
    $('action-panel').classList.add('hidden');
    renderSkinList();
    panel.classList.toggle('hidden', !show);
    positionMenu(lastMenuPos.x, lastMenuPos.y);
  };
  $('menu-action-toggle').onclick = () => {
    const panel = $('action-panel');
    const show = panel.classList.contains('hidden');
    $('skin-panel').classList.add('hidden');
    $('size-panel').classList.add('hidden');
    renderActionCats();
    renderActionList();
    panel.classList.toggle('hidden', !show);
    positionMenu(lastMenuPos.x, lastMenuPos.y);
  };
  $('menu-rand').onclick = () => { petRandom(); syncActionList(); hideMenu(); };
  $('menu-feed').onclick = () => { petFeed(); syncActionList(); hideMenu(); };
  $('menu-gallery').onclick = () => { hideMenu(); openPetGallery(); };
  $('menu-size-toggle').onclick = () => {
    const panel = $('size-panel');
    const show = panel.classList.contains('hidden');
    $('skin-panel').classList.add('hidden');
    $('action-panel').classList.add('hidden');
    renderSizeOptions();
    panel.classList.toggle('hidden', !show);
    positionMenu(lastMenuPos.x, lastMenuPos.y);
  };
  $('menu-reset-pos').onclick = () => {
    S.charX = null; S.charY = null; saveS(); applyCharPos(); hideMenu();
    toast(t('toastBackCorner'));
  };
  $('menu-hide').onclick = () => setHidden(true);
  $('menu-reset').onclick = () => { setSkin('deepseek'); hideMenu(); toast(t('toastSkinReset')); };
  $('menu-open-settings').onclick = () => { hideMenu(); $('settings-modal').classList.remove('hidden'); };
  $('whale-restore').onclick = () => setHidden(false);
  menu.querySelectorAll('[data-toggle]').forEach((el) => {
    el.onclick = () => {
      const key = el.dataset.toggle;
      try {
        if (key === 'fixed') S.movable = !S.movable;
        else {
          const settingKey = MENU_TO_SETTING[key] || key;
          S[settingKey] = !S[settingKey];
          if (settingKey === 'bubble' && S.bubble) showBubble(t('toastBubbleOn'), 2800);
          if (settingKey === 'cursorEnabled') toast(S.cursorEnabled ? t('toastCursorOn') : t('toastCursorOff'));
        }
        saveS(); applySettings();
      } catch (err) { toast(t('toastActionFailed') + err.message, 'err'); }
    };
  });

  // 拖动（仅「可移动」模式下生效）：拖动期间播放「拖曳」动作并循环，松手回待机
  let drag = null;
  $('whale').addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (!S.movable) return;
    const r = $('whale').getBoundingClientRect();
    drag = { sx: e.clientX, sy: e.clientY, x: r.left, y: r.top, moved: false };
  });
  document.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    if (!PET.dragging) petDragStart();
    const x = Math.max(0, Math.min(drag.x + dx, window.innerWidth - $('whale').offsetWidth));
    const y = Math.max(0, Math.min(drag.y + dy, window.innerHeight - 60));
    $('whale').style.left = x + 'px';
    $('whale').style.top = y + 'px';
    $('whale').style.right = 'auto';
    S.charX = Math.round(x); S.charY = Math.round(y);
  });
  document.addEventListener('mouseup', () => {
    if (!drag) return;
    $('whale')._suppressClick = drag.moved;
    if (drag.moved) {
      saveS();
      petDragEnd();
      syncActionList();
    }
    drag = null;
  });

  // 左键点击 → 只从「点击回应」洗牌袋随机抽一种（不缩放、不变形、不改变大小）
  $('whale').addEventListener('click', () => {
    if ($('whale')._suppressClick) { $('whale')._suppressClick = false; return; }
    if (PET.ready) { petClick(); syncActionList(); }
    showBubble();
  });
  // 鼠标悬停 1 秒 → 随机打招呼气泡（不打断当前动作）
  let hoverGreet = 0;
  $('whale').addEventListener('mouseenter', () => {
    clearTimeout(hoverGreet);
    hoverGreet = setTimeout(() => petGreet(), 1000);
  });
  $('whale').addEventListener('mouseleave', () => {
      clearTimeout(hoverGreet);
  });
  // 双击 → 转向 / 换装造型（浏览器默认的选区/缩放行为保持原样，不做拦截）
  $('whale').addEventListener('dblclick', () => {
    if (charLive()) { petTurn(); syncActionList(); }
  });

  // 首次进入显示一次欢迎气泡，让气泡功能可见
  setTimeout(() => { if (!S.hidden) showBubble(); }, 1200);

  petWatchBusy();
  Promise.all([
    fetch('/static/assets/pets/pets.json').then((r) => r.json()),
    fetch('/static/assets/cursors/packs.json').then((r) => r.json()),
    fetch('/static/assets/cursors/sprites.json').then((r) => r.json()).catch(() => ({ packs: {} })),
  ]).then(([pets, cursors, sprites]) => {
    PET.cats = pets.cats || [];
    PET.pets = pets.pets || [];
    PET.ready = true;
    CURSOR_PACKS = cursors.packs;
    CURSOR_STATES = cursors.states;
    SPRITES = sprites || { packs: {} };
    renderSkinList();
    buildSettingsUI();
    applySettings();
    setSkin(S.charSkin || 'deepseek');
    renderActionCats();
    renderActionList();
    renderSizeOptions();
  }).catch(() => { buildSettingsUI(); applySettings(); });
}

/* ---------- 界面右键菜单（全局，独立于角色菜单） ---------- */
function initPageMenu() {
  const menu = $('page-menu');
  const hide = () => menu.classList.add('hidden');
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('#whale, #comp-menu, #page-menu')) return;
    if (e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    e.preventDefault();
    hideMenu();
    syncPageMenu();
    menu.classList.remove('hidden');
    const h = menu.offsetHeight || 230;
    menu.style.left = Math.max(6, Math.min(e.clientX, window.innerWidth - 248)) + 'px';
    menu.style.top = Math.max(6, Math.min(e.clientY, window.innerHeight - h - 8)) + 'px';
  });
  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target)) hide();
  });
  menu.querySelectorAll('[data-page-toggle]').forEach((el) => {
    el.onclick = () => {
      const key = el.dataset.pageToggle;
      S[key] = !S[key];
      saveS(); applySettings(); hide();
      if (key === 'cursorEnabled') toast(S.cursorEnabled ? t('toastCursorOn') : t('toastCursorOff'));
      if (key === 'bubble' && S.bubble) showBubble(t('toastBubbleOn'), 2800);
    };
  });
  $('page-menu-refresh').onclick = () => { hide(); window.location.reload(); };
  $('page-menu-settings').onclick = () => { hide(); $('settings-modal').classList.remove('hidden'); };
}

/* ---------- 左上角头像与名称编辑 ---------- */
const DEFAULT_AVATAR = { type: 'img', value: '/static/assets/avatar-default.png' };
let profileDraft = { name: '', avatar: null, frame: null };

/* ---------- 头像框：23 款位图 + 无边框（用户提供的素材，已去除棋盘格底并统一内圈对齐） ----------
   每张 PNG 的内圈圆心都在画布正中心，ratio = 画布边长 / 头像直径；
   渲染时把 .avatar-frame 设成头像的 ratio 倍，圆环内沿正好贴合圆形头像边缘。 */
const AVATAR_FRAMES = [
  { id: 'none', zh: '无边框', hant: '無邊框', en: 'None', src: '', ratio: 1 },
  { id: 'plum', zh: '红梅枝环', hant: '紅梅枝環', en: 'Red plum ring', src: '/static/assets/frames/plum.png', ratio: 1.4877 },
  { id: 'crown', zh: '金冠紫玫', hant: '金冠紫玫', en: 'Crown & wings', src: '/static/assets/frames/crown.png', ratio: 2.0265 },
  { id: 'crystal', zh: '紫晶星环', hant: '紫晶星環', en: 'Amethyst halo', src: '/static/assets/frames/crystal.png', ratio: 1.5762 },
  { id: 'ribbon', zh: '紫带花环', hant: '紫帶花環', en: 'Violet ribbon ring', src: '/static/assets/frames/ribbon.png', ratio: 1.3028 },
  { id: 'valkyrie', zh: '金翼圣环', hant: '金翼聖環', en: 'Golden wings halo', src: '/static/assets/frames/valkyrie.png', ratio: 1.938 },
  { id: 'starry', zh: '星光萌框', hant: '星光萌框', en: 'Starry smile frame', src: '/static/assets/frames/starry.png', ratio: 1.2625 },
  { id: 'feather', zh: '白羽光环', hant: '白羽光環', en: 'White feather halo', src: '/static/assets/frames/feather.png', ratio: 1.4314 },
  { id: 'mask', zh: '黄金面具', hant: '黃金面具', en: 'Golden mask', src: '/static/assets/frames/mask.png', ratio: 1.4797 },
  { id: 'roseblue', zh: '蓝玫瑰环', hant: '藍玫瑰環', en: 'Blue rose wreath', src: '/static/assets/frames/roseblue.png', ratio: 1.5279 },
  { id: 'flame', zh: '炽金炎环', hant: '熾金炎環', en: 'Blazing gold ring', src: '/static/assets/frames/flame.png', ratio: 1.4797 },
  { id: 'mage', zh: '紫帽魔箭', hant: '紫帽魔箭', en: 'Mage hat & arrow', src: '/static/assets/frames/mage.png', ratio: 2.2597 },
  { id: 'prism', zh: '棱镜光环', hant: '稜鏡光環', en: 'Prism ring', src: '/static/assets/frames/prism.png', ratio: 1.6807 },
  { id: 'laurel', zh: '白帽桂冠', hant: '白帽桂冠', en: 'Hood & laurel', src: '/static/assets/frames/laurel.png', ratio: 1.5279 },
  { id: 'violetwing', zh: '紫金翼环', hant: '紫金翼環', en: 'Violet wings ring', src: '/static/assets/frames/violetwing.png', ratio: 1.6164 },
  { id: 'neko', zh: '招财猫环', hant: '招財貓環', en: 'Lucky cat ring', src: '/static/assets/frames/neko.png', ratio: 1.6727 },
  { id: 'planet', zh: '星球猫环', hant: '星球貓環', en: 'Planet cat ring', src: '/static/assets/frames/planet.png', ratio: 1.3992 },
  { id: 'sakura', zh: '粉樱花环', hant: '粉櫻花環', en: 'Pink blossom wreath', src: '/static/assets/frames/sakura.png', ratio: 1.4877 },
  { id: 'first', zh: '第一名花环', hant: '第一名花環', en: 'First place wreath', src: '/static/assets/frames/first.png', ratio: 1.4555 },
  { id: 'aegis', zh: '金翼圣盾', hant: '金翼聖盾', en: 'Golden aegis ring', src: '/static/assets/frames/aegis.png', ratio: 1.737 },
  { id: 'starcrown', zh: '星冠金环', hant: '星冠金環', en: 'Star crown ring', src: '/static/assets/frames/starcrown.png', ratio: 1.544 },
  { id: 'chibi', zh: '蓝环萌娘', hant: '藍環萌娘', en: 'Azure chibi ring', src: '/static/assets/frames/chibi.png', ratio: 1.4555 },
  { id: 'palette', zh: '彩虹画环', hant: '彩虹畫環', en: 'Rainbow paint ring', src: '/static/assets/frames/palette.png', ratio: 1.351 },
  { id: 'cloud', zh: '云朵萌环', hant: '雲朵萌環', en: 'Cloud buddy ring', src: '/static/assets/frames/cloud.png', ratio: 1.3912 },
];
function avatarFrameById(id) { return AVATAR_FRAMES.find((f) => f.id === id) || AVATAR_FRAMES[0]; }
function avatarFrameName(f) { return CUR_LANG === 'en' ? f.en : CUR_LANG === 'hant' ? f.hant : f.zh; }
function avatarFrameHtml(id) {
  const f = avatarFrameById(id);
  if (!f.src) return '';
  return `<img src="${f.src}" alt="" draggable="false" />`;
}
function applyAvatarFrame(el, id) {
  if (!el) return;
  const f = avatarFrameById(id);
  el.dataset.frame = f.id;
  let span = Array.from(el.children).find((n) => n.classList && n.classList.contains('avatar-frame'));
  if (!span) {
    span = document.createElement('span');
    span.className = 'avatar-frame';
    span.setAttribute('aria-hidden', 'true');
    el.appendChild(span);
  }
  span.style.setProperty('--k', String(f.ratio || 1));
  if (span.dataset.frameId !== f.id) {
    span.innerHTML = avatarFrameHtml(f.id);
    span.dataset.frameId = f.id;
  }
}
function frameAvatarSrc(avatar) {
  const a = avatar || DEFAULT_AVATAR;
  return a && a.type === 'img' && a.value ? a.value : '/static/assets/avatar-default.png';
}
function renderFrameOptions() {
  const box = $('frame-options');
  if (!box) return;
  const cur = profileDraft.frame || 'none';
  const src = frameAvatarSrc(profileDraft.avatar || PROFILE.avatar);
  box.innerHTML = AVATAR_FRAMES.map((f) => `
    <button type="button" class="frame-opt ${cur === f.id ? 'active' : ''}" data-frame="${f.id}" title="${escapeHtml(avatarFrameName(f))}">
      <span class="frame-thumb">
        <span class="frame-av" style="background-image:url('${escapeHtml(src)}')"></span>
        ${f.src ? `<span class="avatar-frame" style="--k:${f.ratio}">${avatarFrameHtml(f.id)}</span>` : ''}
      </span>
      <span class="frame-name">${escapeHtml(avatarFrameName(f))}</span>
    </button>`).join('');
  box.querySelectorAll('[data-frame]').forEach((btn) => {
    btn.onclick = () => {
      profileDraft.frame = btn.dataset.frame;
      renderFrameOptions();
      applyAvatarFrame($('profile-avatar-preview'), profileDraft.frame);
    };
  });
}
function saveProfile() {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(PROFILE)); } catch (e) { /* 忽略存储限制 */ }
}
function applyAvatar(el, avatar) {
  if (!el) return;
  const a = avatar || DEFAULT_AVATAR;
  // 只清掉除头像框之外的内容，避免把 .avatar-frame 一起删掉
  Array.from(el.childNodes).forEach((n) => {
    if (!(n.nodeType === 1 && n.classList && n.classList.contains('avatar-frame'))) el.removeChild(n);
  });
  if (a.type === 'img' && a.value) {
    el.style.backgroundImage = `url("${a.value}")`;
    el.classList.add('has-img');
  } else if (a.type === 'text' && a.value) {
    el.textContent = a.value;
    el.style.backgroundImage = '';
    el.classList.remove('has-img');
  } else {
    applyAvatar(el, DEFAULT_AVATAR);
  }
}
function applyProfile() {
  const avatar = PROFILE.avatar;
  applyAvatar($('brand-mark'), avatar);
  applyAvatarFrame($('brand-mark'), PROFILE.frame);
  applyAvatar($('profile-avatar-preview'), profileDraft.avatar || avatar);
  applyAvatarFrame($('profile-avatar-preview'), profileDraft.frame || PROFILE.frame);
  const title = $('brand-title');
  if (title) title.textContent = PROFILE.name || t('appTitleShort');
  const input = $('profile-name');
  if (input && document.activeElement !== input) input.value = PROFILE.name || '';
  document.title = PROFILE.name ? `${PROFILE.name} · ${t('appSubShort')}` : t('appTitle');
}
function renderAvatarOptions() {
  const options = [
    { ...DEFAULT_AVATAR, title: t('profileDefaultAvatar') },
    ...PET.pets.map((p) => ({ type: 'img', value: '/static/assets/' + (p.avatar || p.skin), title: petName(p) })),
  ];
  if (profileDraft.avatar && profileDraft.avatar.type === 'img' && profileDraft.avatar.value.startsWith('data:')) {
    options.push(profileDraft.avatar);
  }
  const cur = profileDraft.avatar || DEFAULT_AVATAR;
  $('avatar-options').innerHTML = options.map((a, i) => {
    const active = cur && cur.type === a.type && cur.value === a.value;
    const label = `<img src="${escapeHtml(a.value)}" alt="${escapeHtml(a.title || 'Avatar')}" />`;
    return `<button type="button" class="avatar-opt ${active ? 'active' : ''}" data-avatar="${i}" title="${escapeHtml(a.title || a.value)}">${label}</button>`;
  }).join('');
  $('avatar-options').querySelectorAll('[data-avatar]').forEach((btn) => {
    btn.onclick = () => {
      profileDraft.avatar = options[Number(btn.dataset.avatar)];
      renderAvatarOptions();
      renderFrameOptions();
      applyAvatar($('profile-avatar-preview'), profileDraft.avatar);
    };
  });
}
function openProfile() {
  profileDraft = { name: PROFILE.name, avatar: PROFILE.avatar, frame: PROFILE.frame || 'none' };
  $('profile-name').value = PROFILE.name || '';
  renderAvatarOptions();
  renderFrameOptions();
  applyAvatar($('profile-avatar-preview'), profileDraft.avatar);
  applyAvatarFrame($('profile-avatar-preview'), profileDraft.frame);
  $('profile-modal').classList.remove('hidden');
  $('profile-name').focus();
}
function initProfile() {
  $('brand-btn').onclick = openProfile;
  $('profile-close').onclick = () => $('profile-modal').classList.add('hidden');
  $('profile-modal').addEventListener('click', (e) => {
    if (e.target === $('profile-modal')) $('profile-modal').classList.add('hidden');
  });
  $('profile-name').oninput = () => {
    profileDraft.name = $('profile-name').value.trim();
    $('brand-title').textContent = profileDraft.name || t('appTitleShort');
  };
  $('profile-save').onclick = () => {
    PROFILE.name = $('profile-name').value.trim().slice(0, 24);
    PROFILE.avatar = profileDraft.avatar;
    PROFILE.frame = profileDraft.frame || 'none';
    saveProfile();
    applyProfile();
    $('profile-modal').classList.add('hidden');
    toast(t('profileSaved'));
  };
  $('profile-reset').onclick = () => {
    PROFILE = { name: '', avatar: null, frame: 'none' };
    saveProfile();
    openProfile();
    applyProfile();
    toast(t('profileResetDone'));
  };
  $('profile-upload-input').onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 128;
        const ctx = canvas.getContext('2d');
        const side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128);
        profileDraft.avatar = { type: 'img', value: canvas.toDataURL('image/png') };
        renderAvatarOptions();
        renderFrameOptions();
        applyAvatar($('profile-avatar-preview'), profileDraft.avatar);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };
}

/* ---------- AI 提问：读取 .env 里的课程大模型配置；未配置时只显示「请接入 API」提示 ---------- */
const ASK_SAMPLES = {
  zh: [
    '现在有几台设备在外没还？分别是哪些？',
    '哪些设备已经逾期了？',
    'DK-06 现在在谁手上，什么时候借出的？',
    '现在有哪些设备在柜可以借？',
    '设备借出和归还分别要经过哪些步骤？',
    '约定归还日到了但还没点收，算归还了吗？',
  ],
  hant: [
    '現在有幾臺設備在外沒還？分別是哪些？',
    '哪些設備已經逾期了？',
    'DK-06 現在在誰手上，什麼時候借出的？',
    '現在有哪些設備在櫃可以借？',
    '設備借出和歸還分別要經過哪些步驟？',
    '約定歸還日到了但還沒點收，算歸還了嗎？',
  ],
  en: [
    'How many devices are out right now? Which ones?',
    'Which devices are overdue?',
    'Who has DK-06 now, and when was it checked out?',
    'Which devices are in the cabinet and available?',
    'What are the steps to check out and return a device?',
    'A due date has passed but it was not checked in. Is it returned?',
  ],
};
const askState = { configured: false, model: '', loaded: false, busy: false, testing: false, live: '', notice: '', messages: [] };
function askSamples() { return ASK_SAMPLES[CUR_LANG] || ASK_SAMPLES.zh; }
function renderAskStatus() {
  const box = $('ask-status');
  if (!box) return;
  box.className = 'ask-status ' + (askState.configured ? 'on' : 'off');
  const text = askState.configured ? t('askStatusOn')(askState.model) : t('askStatusOff');
  box.innerHTML = `<span class="dot ${askState.configured ? 'dot-cyan' : 'dot-amber'}"></span><b>${escapeHtml(text)}</b>`;
  const input = $('ask-input'), send = $('ask-send'), clear = $('ask-clear'), test = $('ask-test');
  if (input) input.disabled = !askState.configured || askState.busy;
  if (send) send.disabled = !askState.configured || askState.busy;
  if (clear) clear.disabled = askState.busy || !askState.messages.length;
  if (test) {
    test.disabled = askState.testing || askState.busy;
    test.textContent = askState.testing ? t('askTesting') : t('askTest');
  }
}
async function askTest() {
  if (askState.testing || askState.busy) return;
  if (!askState.loaded) await loadAskStatus();
  if (!askState.configured) {
    toast(t('askErrNoApi'), 'warn');
    askState.messages.push({ role: 'error', text: '尚未接入 API：请在项目根目录的 .env 中填写 COURSE_BASE_URL、COURSE_API_KEY、COURSE_MODEL，然后重启服务。' });
    renderAskLog(); renderAskStatus();
    return;
  }
  askState.testing = true;
  renderAskStatus();
  try {
    const res = await api('/api/ai/test', { method: 'POST', body: '{}' });
    if (res.ok) {
      askState.messages.push({ role: 'notice', text: t('askTestOk')(res.model || askState.model, res.ms || 0), detail: res.message || '' });
      toast(t('askTestOk')(res.model || askState.model, res.ms || 0), 'ok');
    } else if (res.code === 'no_api') {
      askState.configured = false;
      askState.messages.push({ role: 'error', text: res.message || t('askErrNoApi') });
    } else {
      askState.messages.push({ role: 'error', text: t('askTestFail') + '\n' + (res.message || '') });
      toast(t('askTestFail'), 'warn');
    }
  } catch (err) {
    askState.messages.push({ role: 'error', text: t('askTestFail') + '\n' + err.message });
  } finally {
    askState.testing = false;
    renderAskStatus();
    renderAskLog();
  }
}
function renderAskChips() {
  const box = $('ask-chips');
  if (!box) return;
  const list = askSamples();
  box.innerHTML = `<span class="ask-chips-label">${escapeHtml(t('askChipsLabel'))}</span>` + list.map((q, i) =>
    `<button type="button" class="ask-chip" data-ask-chip="${i}"${askState.configured ? '' : ' disabled'}>${escapeHtml(q)}</button>`).join('');
  box.querySelectorAll('[data-ask-chip]').forEach((btn) => {
    btn.onclick = () => {
      if (!askState.configured) { toast(t('askErrNoApi'), 'warn'); return; }
      $('ask-input').value = askSamples()[Number(btn.dataset.askChip)] || '';
      askSend();
    };
  });
}
function richText(s) {
  let out = escapeHtml(String(s == null ? '' : s));
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  out = out.replace(/\n{3,}/g, '\n\n').replace(/\n/g, '<br>');
  return out;
}
function renderAskLog() {
  const log = $('ask-log');
  if (!log) return;
  if (askState.loaded && !askState.configured) {
    log.innerHTML = `<div class="ask-setup">
      <div class="ask-setup-title">⚠ ${escapeHtml(t('askSetupTitle'))}</div>
      <p class="ask-setup-desc">${escapeHtml(t('askSetupDesc'))}</p>
      <div class="ask-setup-label">${escapeHtml(t('askSetupSteps'))}</div>
      <pre class="ask-env">COURSE_BASE_URL=https://your-api-host/v1
COURSE_API_KEY=sk-xxxxxxxx
COURSE_MODEL=your-model-name</pre>
      <p class="ask-setup-foot">${escapeHtml(t('askSetupFoot'))}</p>
    </div>`;
    return;
  }
  const rows = [`<div class="ask-msg ask-bot"><span class="ask-who">${escapeHtml(t('askBot'))}</span><div class="ask-bubble">${escapeHtml(t('askWelcome'))}</div></div>`];
  askState.messages.forEach((m) => {
    if (m.role === 'user') {
      rows.push(`<div class="ask-msg ask-user"><span class="ask-who">${escapeHtml(t('askYou'))}</span><div class="ask-bubble">${escapeHtml(m.text)}</div></div>`);
    } else if (m.role === 'assistant') {
      rows.push(`<div class="ask-msg ask-bot"><span class="ask-who">${escapeHtml(t('askBot'))}</span><div class="ask-bubble">${richText(m.text)}</div></div>`);
    } else if (m.role === 'notice') {
      rows.push(`<div class="ask-msg ask-sys ask-ok"><div class="ask-bubble">✓ ${richText(m.text)}</div></div>`);
    } else {
      rows.push(`<div class="ask-msg ask-sys"><div class="ask-bubble">⚠ ${richText(m.text)}</div></div>`);
    }
  });
  if (askState.live) {
    rows.push(`<div class="ask-msg ask-bot"><span class="ask-who">${escapeHtml(t('askBot'))}</span><div class="ask-bubble streaming">${richText(askState.live)}</div></div>`);
    if (askState.notice) rows.push(`<div class="ask-msg ask-sys ask-note"><div class="ask-bubble">⏳ ${escapeHtml(askState.notice)}</div></div>`);
  } else if (askState.busy) {
    rows.push(`<div class="ask-msg ask-bot ask-typing"><span class="ask-who">${escapeHtml(t('askBot'))}</span><div class="ask-bubble">${askState.notice ? '⏳ ' : ''}${escapeHtml(askState.notice || t('askSending'))}</div></div>`);
  }
  log.innerHTML = rows.join('');
  log.scrollTop = log.scrollHeight;
}
async function loadAskStatus() {
  try {
    const res = await api('/api/ai/status');
    askState.configured = !!res.configured;
    askState.model = res.model || '';
  } catch (e) {
    askState.configured = false;
    askState.model = '';
  }
  askState.loaded = true;
  renderAskStatus();
  renderAskChips();
  renderAskLog();
}
async function askStream(question, history, asOf) {
  let res;
  try {
    res = await fetch('/api/ask/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, history, as_of: asOf }),
    });
  } catch (e) {
    return { handled: false };
  }
  const ctype = res.headers.get('content-type') || '';
  if (!res.ok || !res.body || !res.body.getReader || !/event-stream/i.test(ctype)) return { handled: false };
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '', answer = '', finished = false, errorMsg = '', errorCode = '';
  const handle = (raw) => {
    let ev = 'message', data = '';
    raw.split('\n').forEach((line) => {
      if (line.startsWith('event:')) ev = line.slice(6).trim();
      else if (line.startsWith('data:')) data += line.slice(5).trim();
    });
    let obj = {};
    try { obj = JSON.parse(data || '{}'); } catch (e) { obj = {}; }
    if (ev === 'notice') {
      askState.notice = obj.text || '';
      renderAskLog();
    } else if (ev === 'delta') {
      askState.notice = '';
      answer += obj.text || '';
      askState.live = answer;
      renderAskLog();
    } else if (ev === 'done') {
      answer = obj.answer || answer;
      finished = true;
    } else if (ev === 'error') {
      errorCode = obj.code || 'model_error';
      errorMsg = obj.message || '';
      finished = true;
    }
  };
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buf += decoder.decode(chunk.value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        handle(buf.slice(0, idx));
        buf = buf.slice(idx + 2);
      }
      if (finished) break;
    }
    if (!finished && buf.trim()) handle(buf);
  } catch (e) {
    if (!answer) errorMsg = t('askErrModel') + ((e && e.message) || e);
  }
  askState.notice = '';
  askState.live = '';
  if (answer.trim()) askState.messages.push({ role: 'assistant', text: answer });
  if (errorMsg) {
    if (errorCode === 'no_api') askState.configured = false;
    askState.messages.push({ role: 'error', text: errorMsg });
  } else if (!answer.trim()) {
    askState.messages.push({ role: 'error', text: t('askErrModel') });
  }
  return { handled: true };
}
async function askSend() {
  if (askState.busy) return;
  if (!askState.loaded) await loadAskStatus();
  if (!askState.configured) {
    renderAskLog();
    toast(t('askErrNoApi'), 'warn');
    return;
  }
  const input = $('ask-input');
  const question = (input.value || '').trim();
  if (!question) { toast(t('askEmpty'), 'warn'); return; }
  input.value = '';
  askState.messages.push({ role: 'user', text: question });
  askState.busy = true;
  askState.live = '';
  askState.notice = '';
  renderAskLog(); renderAskStatus();
  const history = askState.messages.slice(0, -1).slice(-6).map((m) => ({
    role: m.role === 'user' ? 'user' : 'assistant', content: m.text,
  }));
  const asOf = $('as-of-select').value === 'today' ? '' : $('as-of-select').value;
  try {
    const ret = await askStream(question, history, asOf);
    if (!ret.handled) {
      // 浏览器不支持流式或服务端未返回事件流：退回一次性接口
      const res = await api('/api/ask', { method: 'POST', body: JSON.stringify({ question, history, as_of: asOf }) });
      if (res.ok) {
        askState.messages.push({ role: 'assistant', text: res.answer || '' });
      } else if (res.code === 'no_api') {
        askState.configured = false;
        askState.messages.push({ role: 'error', text: res.message || t('askErrNoApi') });
      } else {
        askState.messages.push({ role: 'error', text: res.message || t('askErrModel') });
      }
    }
  } catch (err) {
    askState.messages.push({ role: 'error', text: t('askErrModel') + ((err && err.message) || err) });
  } finally {
    askState.live = '';
    askState.notice = '';
    askState.busy = false;
    renderAskStatus(); renderAskChips(); renderAskLog();
  }
}
function initAsk() {
  const form = $('ask-form');
  if (!form) return;
  form.addEventListener('submit', (e) => { e.preventDefault(); askSend(); });
  const testBtn = $('ask-test');
  if (testBtn) testBtn.onclick = () => askTest();
  $('ask-clear').onclick = () => {
    if (askState.busy) return;
    askState.messages = [];
    askState.live = ''; askState.notice = '';
    renderAskLog(); renderAskStatus();
  };
  loadAskStatus();
}

/* ---------- 约定归还日：自定义日历选择器（点击输入框即弹出日历，不需要手输） ---------- */
var DP = { el: null, input: null, y: 0, m: 0, sel: '' };
const DP_WEEK = {
  zh: ['日', '一', '二', '三', '四', '五', '六'],
  hant: ['日', '一', '二', '三', '四', '五', '六'],
  en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
};
const DP_MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function dpFmt(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dpParse(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str || '')) return null;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
}
function dpRender() {
  if (!DP.el) return;
  const lang = CUR_LANG === 'en' ? 'en' : CUR_LANG === 'hant' ? 'hant' : 'zh';
  const week = DP_WEEK[lang];
  DP.el.querySelector('#dp-title').textContent = lang === 'en'
    ? `${DP_MONTHS_EN[DP.m]} ${DP.y}`
    : `${DP.y} 年 ${DP.m + 1} 月`;
  DP.el.querySelector('#dp-week').innerHTML = week.map((w) => `<span>${w}</span>`).join('');
  const first = new Date(DP.y, DP.m, 1).getDay();
  const days = new Date(DP.y, DP.m + 1, 0).getDate();
  const prevDays = new Date(DP.y, DP.m, 0).getDate();
  const today = dpFmt(new Date());
  let html = '';
  for (let i = 0; i < 42; i++) {
    let y = DP.y, m = DP.m, d;
    if (i < first) { d = prevDays - first + 1 + i; m = DP.m - 1; if (m < 0) { m = 11; y--; } }
    else if (i >= first + days) { d = i - first - days + 1; m = DP.m + 1; if (m > 11) { m = 0; y++; } }
    else { d = i - first + 1; }
    const date = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const cls = ['dp-day'];
    if (y !== DP.y || m !== DP.m) cls.push('other');
    if (date === today) cls.push('today');
    if (date === DP.sel) cls.push('sel');
    html += `<button type="button" class="${cls.join(' ')}" data-date="${date}">${d}</button>`;
  }
  DP.el.querySelector('#dp-grid').innerHTML = html;
  DP.el.querySelector('#dp-today').textContent = t('dpToday');
  DP.el.querySelector('#dp-clear').textContent = t('dpClear');
  DP.el.querySelector('#dp-close').textContent = t('dpClose');
}
function dpOpen() {
  if (!DP.el || !DP.input) return;
  const cur = dpParse(DP.input.value);
  const base = cur || new Date();
  DP.y = base.getFullYear();
  DP.m = base.getMonth();
  DP.sel = cur ? DP.input.value : '';
  DP.el.classList.remove('hidden');
  dpRender();
  const r = DP.input.getBoundingClientRect();
  const w = DP.el.offsetWidth || 264;
  const h = DP.el.offsetHeight || 300;
  let left = Math.min(r.left, window.innerWidth - w - 8);
  left = Math.max(8, left);
  let top = r.bottom + 6;
  if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
  DP.el.style.left = left + 'px';
  DP.el.style.top = top + 'px';
  document.querySelectorAll('.date-field.open').forEach((n) => n.classList.remove('open'));
  const f = DP.input.closest('.date-field');
  if (f) f.classList.add('open');
}
function dpClose() {
  if (!DP.el) return;
  DP.el.classList.add('hidden');
  document.querySelectorAll('.date-field.open').forEach((n) => n.classList.remove('open'));
}
function dpPick(val) {
  if (!DP.input) return;
  DP.input.value = val || '';
  DP.sel = val || '';
  DP.input.dispatchEvent(new Event('change', { bubbles: true }));
  dpClose();
}
function dpShift(n) {
  DP.m += n;
  if (DP.m < 0) { DP.m = 11; DP.y--; }
  if (DP.m > 11) { DP.m = 0; DP.y++; }
  dpRender();
}
function refreshDatePicker() {
  if (typeof DP !== 'undefined' && DP && DP.el && !DP.el.classList.contains('hidden')) dpRender();
}
function initDatePicker() {
  const input = $('q-due');
  if (!input) return;
  // 给输入框包一层 .date-field 并叠上日历图标
  const field = document.createElement('span');
  field.className = 'date-field';
  input.parentNode.insertBefore(field, input);
  field.appendChild(input);
  const ico = document.createElement('span');
  ico.className = 'date-ico';
  ico.setAttribute('aria-hidden', 'true');
  ico.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 14h2M14 14h2M8 17.5h2M14 17.5h2"/></svg>';
  field.appendChild(ico);

  const el = document.createElement('div');
  el.id = 'date-picker';
  el.className = 'datepicker hidden';
  el.setAttribute('role', 'dialog');
  el.innerHTML = `
    <div class="dp-head">
      <button type="button" class="dp-nav" data-dp="prev" aria-label="prev">&#8249;</button>
      <span class="dp-title" id="dp-title"></span>
      <button type="button" class="dp-nav" data-dp="next" aria-label="next">&#8250;</button>
    </div>
    <div class="dp-week" id="dp-week"></div>
    <div class="dp-grid" id="dp-grid"></div>
    <div class="dp-foot">
      <button type="button" class="dp-today-btn" id="dp-today"></button>
      <button type="button" id="dp-clear"></button>
      <span class="grow"></span>
      <button type="button" id="dp-close"></button>
    </div>`;
  document.body.appendChild(el);
  DP.el = el;
  DP.input = input;

  el.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-dp]');
    if (nav) { dpShift(nav.dataset.dp === 'next' ? 1 : -1); return; }
    const day = e.target.closest('.dp-day');
    if (day) { dpPick(day.dataset.date); return; }
    if (e.target.id === 'dp-today') { dpPick(dpFmt(new Date())); return; }
    if (e.target.id === 'dp-clear') { dpPick(''); return; }
    if (e.target.id === 'dp-close') dpClose();
  });
  input.addEventListener('focus', dpOpen);
  input.addEventListener('click', dpOpen);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); dpOpen(); }
    if (e.key === 'Escape') { dpClose(); input.blur(); }
  });
  document.addEventListener('mousedown', (e) => {
    if (!DP.el || DP.el.classList.contains('hidden')) return;
    const path = (e.composedPath && e.composedPath()) || [];
    if (path.includes(DP.el) || e.target === input) return;
    dpClose();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && DP.el) dpClose();
  });
  window.addEventListener('resize', dpClose);
}

/* ---------- 事件绑定与启动 ---------- */
document.querySelectorAll('.quick-tabs .tab').forEach((t) => {
  t.onclick = () => switchQuick(t.dataset.action);
});
$('q-asset').onchange = updateQuickStatus;
function debounce(fn, wait = 120) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}
$('device-filter').oninput = debounce(() => { renderQuickOptions(); renderDevices(); });
$('record-q').oninput = debounce(renderRecords);
$('record-state').onchange = renderRecords;
$('as-of-select').onchange = () => loadAll().catch((err) => toast(err.message, 'err'));

initSettings();
initCursorFx();
initCompanion();
window.addEventListener('resize', debounce(() => { petLayout(); }, 160));
document.addEventListener('visibilitychange', () => {
  if (!PET.cur) return;
  if (document.hidden) { petPauseAll(); clearTimeout(PET.autoTimer); return; }
  if (charLive()) {
    const rec = PET.videos.get(PET.actionId);
    if (rec) {
      const pr = rec.el.play();
      if (pr && pr.catch) pr.catch(() => {});
    } else if (PET.actionId) {
      petPlay(PET.actionId, { mode: PET.mode, loop: true, restart: false });
    }
    if (PET.mode === 'idle') petScheduleAuto();
  }
});
initPageMenu();
initNav();
initMaster();
initProfile();
initDatePicker();
initAsk();
applySettings();
loadAll().catch((err) => toast(t('toastLoadFailed') + err.message, 'err'));
