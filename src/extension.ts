import * as fs from 'fs';
import * as path from 'path';
import {
    commands,
    debug,
    DebugAdapterExecutable,
    DebugConfiguration,
    ExtensionContext,
    Uri,
    window,
    workspace,
} from 'vscode';
import {
    ExecuteCommandRequest,
    LanguageClient,
    LanguageClientOptions,
    NotificationType,
    ServerOptions,
} from 'vscode-languageclient/node';

let client: LanguageClient;

interface CoolDebugNotification {
    program: string;
    source?: string | null;
}

export async function activate(context: ExtensionContext): Promise<void> {
    const cliBinary = resolveServerBinary(context);
    if (!cliBinary) {
        window.showErrorMessage('COOL: No server binary found for this platform.');
        return;
    }

    context.subscriptions.push(
        debug.registerDebugAdapterDescriptorFactory('cool', {
            createDebugAdapterDescriptor: () => {
                const debuggerName = process.platform === 'win32' ? 'netcoredbg.exe' : 'netcoredbg';
                const bundledDebugger = context.asAbsolutePath(
                    path.join('server', getPlatformDir(), 'netcoredbg', debuggerName),
                );
                const debuggerPath = process.env.COOL_DEBUGGER ||
                    (fs.existsSync(bundledDebugger) ? bundledDebugger : undefined);
                return new DebugAdapterExecutable(cliBinary, ['dap'], debuggerPath
                    ? { env: { COOL_DEBUGGER: debuggerPath } }
                    : undefined);
            },
        }),
        debug.registerDebugConfigurationProvider('cool', {
            resolveDebugConfiguration(_folder, config) {
                if (!config.type && !config.request && !config.name) {
                    const uri = activeCoolFile();
                    return uri ? launchConfiguration(uri, config.noDebug === true) : undefined;
                }
                return config;
            },
            resolveDebugConfigurationWithSubstitutedVariables(_folder, config) {
                // Running does not need netcoredbg, so use the language server's runner instead.
                if (config.noDebug && typeof config.program === 'string') {
                    void runFile(toUri(config.program));
                    return undefined;
                }
                return config;
            },
        }),
        commands.registerCommand('cool.runFile', (resource?: Uri) => {
            const uri = resource ?? activeCoolFile();
            if (uri) void runFile(uri);
        }),
        commands.registerCommand('cool.debugFile', (resource?: Uri) => {
            const uri = resource ?? activeCoolFile();
            if (uri) void startDebugging(uri.toString());
        }),
    );

    const clientOptions: LanguageClientOptions = {
        documentSelector: [{ scheme: 'file', language: 'cool' }],
        synchronize: {
            fileEvents: workspace.createFileSystemWatcher('**/*.cool'),
        },
    };

    const serverOptions: ServerOptions = { command: cliBinary, args: ['lsp'] };

    client = new LanguageClient(
        'cool-language-server',
        'COOL Language Server',
        serverOptions,
        clientOptions
    );

    client.registerFeature({
        getState: () => ({ kind: 'static' }),
        fillClientCapabilities(capabilities) {
            capabilities.experimental = { coolDebug: true };
        },
        initialize() {},
        clear() {},
    });
    context.subscriptions.push(
        client.onNotification(new NotificationType<CoolDebugNotification>('cool/debug'), async ({ program, source }) => {
            await startDebugging(program, source ?? undefined);
        }),
    );

    await client.start();
}

export function deactivate(): Thenable<void> | undefined {
    return client?.stop();
}

function activeCoolFile(): Uri | undefined {
    const document = window.activeTextEditor?.document;
    if (document?.languageId !== 'cool' || document.uri.scheme !== 'file') {
        void window.showErrorMessage('COOL: Open a .cool file to run or debug.');
        return undefined;
    }
    return document.uri;
}

function toUri(program: string): Uri {
    return /^[a-z][\w+.-]+:\/\//i.test(program) ? Uri.parse(program) : Uri.file(program);
}

function launchConfiguration(uri: Uri, noDebug = false): DebugConfiguration {
    return {
        type: 'cool',
        request: 'launch',
        name: noDebug ? 'Run COOL' : 'Debug COOL',
        program: uri.fsPath,
        ...(noDebug ? { noDebug } : {}),
    };
}

async function runFile(uri: Uri): Promise<void> {
    if (!client?.isRunning()) {
        void window.showErrorMessage('COOL: The language server is not running.');
        return;
    }
    client.outputChannel.show(true);
    try {
        await client.sendRequest(ExecuteCommandRequest.type, { command: 'cool.run', arguments: [uri.toString()] });
    } catch (error) {
        void window.showErrorMessage(`COOL: Could not run ${path.basename(uri.fsPath)}: ${error}`);
    }
}

async function startDebugging(program: string, source?: string): Promise<void> {
    const uri = toUri(program);
    const document = workspace.textDocuments.find((d) => d.uri.toString() === uri.toString());
    const text = source ?? (document?.isDirty ? document.getText() : undefined);
    try {
        const started = await debug.startDebugging(workspace.getWorkspaceFolder(uri), {
            ...launchConfiguration(uri),
            ...(text !== undefined ? { source: text } : {}),
        });
        if (!started) void window.showErrorMessage('COOL: Could not start debugging.');
    } catch (error) {
        void window.showErrorMessage(`COOL: Could not start debugging: ${error}`);
    }
}

function resolveServerBinary(context: ExtensionContext): string | undefined {
    const platform = getPlatformDir();
    const binaryName = process.platform === 'win32' ? 'Cli.exe' : 'Cli';

    // Multi-platform VSIX: server/<platform>/Cli[.exe]
    const multiPlatform = context.asAbsolutePath(path.join('server', platform, binaryName));
    if (fs.existsSync(multiPlatform)) return multiPlatform;

    // Single-platform VSIX fallback: server/Cli[.exe]
    const singlePlatform = context.asAbsolutePath(path.join('server', binaryName));
    if (fs.existsSync(singlePlatform)) return singlePlatform;

    return undefined;
}

function getPlatformDir(): string {
    const p = process.platform;
    const a = process.arch;
    if (p === 'win32') return 'win-x64';
    if (p === 'darwin') return a === 'arm64' ? 'osx-arm64' : 'osx-x64';
    return a === 'arm64' ? 'linux-arm64' : 'linux-x64';
}
