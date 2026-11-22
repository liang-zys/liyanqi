# 属于她的小网站

送给 lyq 的个人小站。手机优先、纯静态、无需后端，已适配微信内置浏览器。

- 线上地址：https://liang-zys.github.io/liyanqi/
- 仓库：https://github.com/liang-zys/liyanqi

## 功能

- 在一起天数、生日倒计时与每日祝福语
- 本地留言板，最多保留最近 120 条记录
- 生日年册、独立生日动画与音乐
- 回忆密码锁、今日小惊喜、生理期关怀
- 分享卡片、主屏幕图标与核心页面离线访问

## 目录

```text
index.html              主站页面骨架
birthday.html           生日页骨架，首次进入时才加载
css/
  style.css             主站样式
  birthday.css          生日页样式
js/
  data.js               日期、祝福语、回复、惊喜和词云文案
  app.js                主站交互逻辑
  birthday.js           生日动画逻辑
music/                  AAC 音频，点击播放后才下载
icons/                  主屏幕图标
manifest.webmanifest    主屏幕安装配置
sw.js                   核心资源离线缓存
祝福语.txt              可独立更新的每日祝福语
```

## 本地运行

需要 Node.js 20.19+ 或 22.12+。

```bash
npm install
npm run dev
```

构建与验证：

```bash
npm run build
npx playwright install chromium
npm test
```

测试脚本不保存回忆明文密码；设置 `MEMORY_PASSWORD` 环境变量后，会额外验证正确密码解锁与重新锁定。`dist/` 是完整静态站点，可直接部署到 GitHub Pages。源文件本身也可直接静态托管，不需要执行构建。

## 日常修改

- 日期、称呼、惊喜、关键词回复和生日词云：改 `js/data.js`。
- 每日祝福语：改 `祝福语.txt`，页面优先读取它，失败时使用 `data.js` 中的备份。
- 主站功能：改 `js/app.js`；生日动画：改 `js/birthday.js`。
- 更换分享图：替换 `cover-v3.jpg` 并同步更新 `index.html` 中的 Open Graph 地址。
- 发布前执行 `npm run build` 和 `npm test`，再提交 `dist/` 中的文件或等价源文件。

## 隐私与限制

- 留言只保存在当前浏览器的 `localStorage`，不会同步到其他设备，清除浏览器数据会丢失。
- 回忆密码使用 SHA-256 哈希校验，只能防随手查看；公开仓库和纯前端页面不能保护真正的私密内容。
- 离线缓存采用网络优先策略，音乐不预缓存；微信内置浏览器通常不提供 PWA 安装入口，可在 Safari 或 Chrome 添加到主屏幕。
