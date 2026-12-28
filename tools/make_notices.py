import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
apache = open(os.path.join(ROOT, 'build', 'Apache-2.0.txt'), encoding='utf-8').read().strip()
mit = '''MIT License

Copyright (c) <year> <copyright holders>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.'''
bsd = '''BSD 3-Clause License

Copyright (c) <year> <copyright holders>
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.'''
head = '''# THIRD_PARTY_NOTICES.md — 第三方组件与许可证

本包仅直接使用下列开源组件；精确版本由 Cargo.lock、workspace/web/package-lock.json、solution/web/package-lock.json、verifier/ui/package-lock.json 锁定。未使用 Copyleft 或非商用许可组件。

## 直接依赖

| 组件 | 版本/范围 | 用途 | 许可证 | 上游 |
| --- | --- | --- | --- | --- |
| serde | 1.x（Cargo.lock 锁定） | dims/query/报告序列化与反序列化 | MIT OR Apache-2.0 | https://crates.io/crates/serde |
| serde_json | 1.x（Cargo.lock 锁定） | JSON 输出 | MIT OR Apache-2.0 | https://crates.io/crates/serde_json |
| wasm-bindgen | 0.2.92 | WASM 导出与 JS 互操作 | MIT OR Apache-2.0 | https://crates.io/crates/wasm-bindgen |
| js-sys | 0.3.69 | JS 函数回调类型 | MIT OR Apache-2.0 | https://crates.io/crates/js-sys |
| react / react-dom | 18.3.1 | 页面 UI | MIT | https://reactjs.org/ |
| vite | 5.4.11 | 页面构建与本地预览 | MIT | https://vitejs.dev/ |
| @vitejs/plugin-react | 4.3.4 | Vite React 插件 | MIT | https://github.com/vitejs/vite-plugin-react |
| @playwright/test | 1.49.1 | 页面自动化验收（仅 verifier/ui） | Apache-2.0 | https://playwright.dev/ |

Cargo.lock / package-lock.json 还固定了上述组件的传递依赖（同样为 MIT、Apache-2.0 或 BSD-3-Clause 等宽松许可），其版本与完整性哈希见锁文件。

## 许可证原文

### MIT License

```text
'''+ mit + '''
```

### BSD 3-Clause License

```text
'''+ bsd + '''
```

### Apache License, Version 2.0

```text
'''+ apache + '''
```
'''
with open(os.path.join(ROOT, 'THIRD_PARTY_NOTICES.md'), 'w', encoding='utf-8', newline='\n') as fh:
    fh.write(head)
print('NOTICES_OK chars=%d' % len(head))