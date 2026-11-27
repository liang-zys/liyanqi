# 属于她的小网站

送给 lyq 的个人小站。手机优先、纯静态、无需后端，已适配微信内置浏览器。

- 线上地址：https://liang-zys.github.io/liyanqi/
- 仓库：https://github.com/liang-zys/liyanqi

## 功能

- 在一起天数、生日倒计时与每日祝福语
- 本地留言板，最多保留最近 120 条记录
- 生日年册、独立生日动画与音乐
- 回忆密码锁、月份时间轴、带图新增与 JSON 导出/导入
- 今日小惊喜、生理期关怀
- 分享卡片、iOS 主屏幕引导与核心页面离线访问

## 目录

```text
index.html              主站页面骨架
birthday.html           生日页骨架，首次进入时才加载
css/
  style.css             主站样式
  birthday.css          生日页样式
js/
  data.js               日期、祝福语、回复、初始回忆和词云文案
  app.js                主站交互逻辑
  memories.js           回忆时间轴、本地存储、图片压缩与备份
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
- 内置回忆：改 `js/data.js` 的 `initialMemories`，不要修改既有节点内容；日常新增直接解锁回忆页，点「新增回忆」即可。
- 回忆图片会自动压缩至单张 1MB 内，新增记录保存在 IndexedDB；换手机前使用「导出备份」，在另一台设备上用「导入备份」恢复。
- 更换分享图：替换 `cover-v3.jpg` 并同步更新 `index.html` 中的 Open Graph 地址。
- 发布前执行 `npm run build` 和 `npm test`，再提交 `dist/` 中的文件或等价源文件。

## 隐私与限制

- 留言只保存在当前浏览器的 `localStorage`，新增回忆优先保存在 `IndexedDB`；两者都不会自动同步到其他设备，清除浏览器数据会丢失，请定期导出 JSON 备份。
- 回忆密码使用 SHA-256 哈希校验，新增/备份入口沿用同一把密码锁；它只能防随手查看，公开仓库和纯前端页面不能保护真正的私密内容。
- 离线缓存采用网络优先策略，音乐不预缓存；微信内置浏览器通常不提供 PWA 安装入口，可在 Safari 或 Chrome 添加到主屏幕。
