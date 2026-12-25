# kuku.file-tools (`File Manager & APK Tools` v1.1.0)

Standalone Apache-2.0 official KuKu Remote workspace & settings plugin implementing dual-pane Local/Remote file management, breadcrumb navigation (`/` / `@drives` / `/@drives`), cross-pane drag-and-drop, native OS file-drop forwarding, background transfer queue monitoring, and Android APK handoff.

## Architecture
- `ui/engine.js` (`KuKuFileToolsEngine`): Zero-dependency UMD path, breadcrumb, sorting, byte-rate, and transfer queue domain engine.
- `ui/app.js`: Strict-CSP zero-`innerHTML` sandbox UI supporting `?surface=workspace|modal|settings` over JSON-RPC 2.0 (`ABI 1.6.0`).
- `locales/*.json`: 10 canonical locale bundles (`en`, `zh-CN`, `zh-TW`, `ja`, `es`, `de`, `pt-BR`, `ru`, `ko`, `fr`).
- `tests/engine.test.mjs`: Standalone Node unit tests (`node --test tests/engine.test.mjs`).
