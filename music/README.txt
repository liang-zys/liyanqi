music/ —— 方大同《Love Song》（仅个人使用，不商用）

- love-song-full.m4a：完整版，4:29，AAC 96kbps，约 3.2MB，主站选歌面板使用。
- love-song.m4a：生日站专用裁剪版，40.0 秒，AAC 96kbps，约 483KB。
  - 原曲 00:48.2 开始裁；第 10.0 秒是副歌「Love Song 一直想写一首」。
  - 保留原裁剪的渐入、淡出，生日页另有 2.6 秒代码音量渐入。

两个文件都按需加载，不进入 PWA 预缓存。主站首次点击播放时才设置 src；生日页 preload="none"。
换歌时保持文件名不变，或同步修改 index.html 的 data-src 与 birthday.html 的 source src。
