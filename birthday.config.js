/*
 * Birthday Surprise · Gallery Minimal
 *
 * 寿星姓名、年龄、日期、照片和祝福都在这里修改。
 * 字符串中的 {name}、{nickname}、{age} 会自动替换为下面对应的值。
 */

window.BIRTHDAY_CONFIG = {
  siteTitle: "Birthday Surprise",
  editionLabel: "Gallery Minimal · 生日互动手稿",

  // 每个页面顶部说明与页脚文字都可独立修改
  sceneMeta: {
    envelope: {
      topTitle: "信封取卡",
      topSubtitle: "从信封袋里取出贺卡",
      footerLeft: "Gallery Minimal · 生日互动手稿",
      footerRight: "01 / 05 · 把卡片向上取出"
    },
    notes: {
      topTitle: "打开的贺卡",
      topSubtitle: "便利贴后面藏着幸运星",
      footerLeft: "02 / 05 · 掀开便利贴",
      footerRight: "点击任意一张，穿过它"
    },
    wishes: {
      topTitle: "挂着的祝福卡",
      topSubtitle: "拖拽 · 惯性 · 回摆",
      footerLeft: "03 / 05 · 拖动任意挂卡",
      footerRight: "松手后按惯性回摆"
    },
    age: {
      topTitle: "年龄生日祝福",
      topSubtitle: "只保留一行文字",
      footerLeft: "04 / 05 · 年龄祝福",
      footerRight: "点击任意位置进入日历"
    },
  },

  birthdayPerson: "小满",
  nickname: "小满",
  birthdayAge: 19,
  birthdayDate: "2027-01-08T00:00:00",

  // 可替换为寿星真实照片；建议 4:5 竖图
  portrait: {
    src: "./assets/photos/portrait.jpg",
    alt: "寿星拍立得照片（预留）",
    caption: "{age} 岁的 {name}",
    placeholderKicker: "预留图片",
    placeholderTitle: "portrait",
    placeholderMeta: "4:5 · 拍立得照片"
  },

  // 页面 01：从信封里取出贺卡
  envelope: {
    sideLeft: "Birthday",
    sideRight: "For {name}",
    statementLine1: "Take the card out",
    statementLine2: "and open this day.",
    mainCardLine1: "Happy",
    mainCardLine2: "Birthday",
    mainCardMini: "A DAY FOR YOU",
    mainCardFoot: "WITH LOVE",
    coralCardLine1: "For",
    coralCardLine2: "You",
    coralCardSmall: "MAKE A WISH",
    pinkCardLine1: "with",
    pinkCardLine2: "love"
  },

  // 页面 02：贺卡打开 + 便利贴与幸运星
  greetingCard: {
    centerArtwork: "./assets/decorations/name-artwork.png",
    centerArtworkAlt: "生日祝福艺术字（可替换图片）",
    replayLabel: "Replay / 返回信封",
    stickyNoteCount: 60,
    stickyNotePhrases: [
      "开心", "被爱", "自由", "发光", "好运",
      "勇敢", "松弛", "看海", "睡饱", "顺利",
      "相见", "平安", "热烈", "浪漫", "慢慢来",
      "做自己", "有花", "有风", "有光", "有惊喜"
    ]
  },

  // 页面 03：一排挂着的祝福卡片，可拖拽摆动
  hangingWishes: {
    kicker: "一排挂着的祝福",
    title: "挑一张，轻轻拖动它。",
    message: "它们像风铃一样挂在线上。拖起来再松手，会带着惯性慢慢摆回去。",
    dragHint: "按住任意一张卡片拖动，松手观察回摆",
    nextButtonText: "把下一页留给你",
    items: [
      { text: "愿你永远有重新出发的勇气", accent: "peach" },
      { text: "愿你被认真看见，也被温柔记得", accent: "mint" },
      { text: "愿你想要的光，都正好落在你身上", accent: "blue" },
      { text: "愿你忙时有方向，闲时有花香", accent: "gold" },
      { text: "愿你的新一岁，轻轻松松就很好", accent: "rose" }
    ]
  },

  // 页面 04：年龄横条从 0 走到 birthdayAge，随后出现拍立得与烟花
  age: {
    birthdayLine: "{age}岁生日快乐"
  },

  // 页面 05：日历倒计时，每过一秒撕落一页纸
  calendar: {
    toplineLeft: "GRAPHIC TICKET",
    toplineRight: "ROLL PAPER",
    tornPrefix: "TORN:",
    footerText: "YOUR SPECIAL DAY IS COMING",
    cardPrefix: "CARD",
    countdownOverride: ""
  },

  backgroundMusic: {
    src: "./assets/music/birthday.mp3",
    volume: 0.65,
    fadeInMs: 1200,
    enabled: false
  }
};
