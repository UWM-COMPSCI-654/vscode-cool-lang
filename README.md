# vscode-cool-lang
Syntax highlighting, language services, and debugging for COOL in VS Code.

[Link](https://marketplace.visualstudio.com/items?itemName=amir734jj.cool-uwm)

[Publish doc](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)

## Run and debug

Open a `.cool` file and use the editor's **Run** menu (top right):

- **Run COOL File** (or **Run Without Debugging**, `Ctrl+F5`) runs the file
  through the language server. Output appears in the **COOL Language Server**
  channel. Unsaved edits are used.
- **Debug COOL File** (or **Start Debugging**, `F5`) supports breakpoints and
  stepping. The published VSIX bundles [netcoredbg](https://github.com/Samsung/netcoredbg)
  for Windows x64, Linux x64 and ARM64, and Apple Silicon macOS. The bundled
  release has no Intel Mac or native Windows ARM64 binary. If a bundled
  debugger isn't available, install a compatible one and add it to `PATH`.
  To use a specific debugger, set `COOL_DEBUGGER` to its executable path
  in the environment that starts VS Code. This overrides the bundled copy.

The **Run COOL** and **Debug COOL** links above `Main` do the same. You don't
need a `launch.json`.

## Contributions 
- [z-eric](https://github.com/z-eric) - Fixed regex for builtins and methods - Feb 3, 2026
