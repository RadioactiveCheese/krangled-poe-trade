import path from "path";
import { app } from "electron";
import { ServerEvents } from "../server";
import { promises as fs, existsSync } from "fs";
import type { IpcEventPayload } from "../../../ipc/types";
import { Logger } from "../RemoteLogger";

enum FileChannel {
  Item = "item",
  ClientLog = "client-log",
}

type WriteRequest = IpcEventPayload<"CLIENT->MAIN::write-data">;

export class FileWriter {
  // NOTE: not just for csv now, but keeping for back combat
  private defaultUploadsPath = path.join(
    app.getPath("userData"),
    "apt-data/poe2",
    "csv-data",
  );

  private uploadsPath = this.defaultUploadsPath;

  private files: Record<FileChannel, fs.FileHandle | null> = {
    [FileChannel.Item]: null,
    [FileChannel.ClientLog]: null,
  };

  private session: { name: string; header: string } | null = null;

  /** Folders whose client log was started since the app or a reparse began. */
  private startedLogs = new Set<string>();

  private _enabled = false;

  private _currentDateTime = 0;

  /** Requests run one at a time, so a line never overtakes the file opening. */
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private server: ServerEvents,
    private logger: Logger,
  ) {
    this.server.onEventAnyClient("CLIENT->MAIN::write-data", (e) => {
      if (!this._enabled) return;
      this.enqueue(() => this.handle(e));
    });
  }

  async restart(enabled: boolean, outputPath: string | null) {
    this._enabled = enabled;
    const folder = outputPath?.length ? outputPath : this.defaultUploadsPath;
    this.enqueue(async () => {
      if (folder === this.uploadsPath) return;
      this.uploadsPath = folder;
      // the next write opens its file in the new folder
      if (this.files[FileChannel.ClientLog]) {
        await this.closeChannel(FileChannel.ClientLog);
      }
      const session = this.files[FileChannel.Item] && this.session;
      if (session) {
        await this.closeChannel(FileChannel.Item);
        await this.startSession(session.name, session.header);
      }
    });
  }

  /** Closes the client log, and starts it over with the next event. */
  public flushClientLogFile() {
    this.enqueue(async () => {
      this.startedLogs.delete(this.uploadsPath);
      if (this.files[FileChannel.ClientLog]) {
        await this.closeChannel(FileChannel.ClientLog);
      }
    });
  }

  private enqueue(task: () => Promise<void>) {
    this.queue = this.queue.then(task).catch((error) => {
      this.logger.write(`error [FileWriter] ${(error as Error).message}`);
    });
  }

  private async handle(e: WriteRequest) {
    switch (e.action) {
      case "client-log-event":
        if (!this.files[FileChannel.ClientLog]) {
          // start over once per run, but keep it when returning to a folder
          const isNew = !this.startedLogs.has(this.uploadsPath);
          await this.openChannel(
            "client-log.ndjson",
            FileChannel.ClientLog,
            isNew,
          );
          this.startedLogs.add(this.uploadsPath);
        }
        if (e.data.ts < this._currentDateTime) {
          this.logger.write(
            `warn [FileWriter] time just went backwards: ${e.data.ts} < ${this._currentDateTime}`,
          );
        }
        this._currentDateTime = e.data.ts;
        await this.writeLine(JSON.stringify(e.data), FileChannel.ClientLog);
        if (e.close) await this.closeChannel(FileChannel.ClientLog);
        break;
      case "log-item":
        await this.writeLine(e.text, FileChannel.Item);
        break;
      case "session":
        if (!e.start) {
          await this.closeChannel(FileChannel.Item);
        } else if (!e.name || !e.header || /[\\/:\0]/.test(e.name)) {
          this.logger.write("error [FileWriter] Invalid session start event.");
        } else {
          await this.startSession(e.name, e.header);
        }
        break;
    }
  }

  private async startSession(name: string, header: string) {
    this.session = { name, header };
    if (await this.openChannel(name + ".csv", FileChannel.Item)) {
      await this.writeLine(header, FileChannel.Item);
    }
  }

  private async closeChannel(channel: FileChannel) {
    const file = this.files[channel];
    if (!file) {
      this.logger.write(
        `error [FileWriter] Channel ${channel} already closed.`,
      );
      return;
    }
    this.files[channel] = null;
    await file.close();
    this.logger.write(`info [FileWriter] Channel ${channel} closed.`);
  }

  private async writeLine(line: string, channel: FileChannel) {
    const file = this.files[channel];
    if (!file) {
      this.logger.write(
        `error [FileWriter] Unable to write to channel ${channel}, channel closed.`,
      );
      return;
    }
    await file.write(line + "\n");
  }

  /**
   * Opens a channel, 'w' if file doesn't exist, 'a' if it does
   * @param filename name of a file inside the output folder
   * @param channel Which channel to open
   * @param overwrite if it should open in 'w' always
   * @returns true if a file was created, false if it already existed
   */
  private async openChannel(
    filename: string,
    channel: FileChannel,
    overwrite: boolean = false,
  ): Promise<boolean> {
    await fs.mkdir(this.uploadsPath, { recursive: true });
    const filePath = path.join(this.uploadsPath, filename);
    const mode = overwrite || !existsSync(filePath) ? "w" : "a";

    const file = await fs.open(filePath, mode);
    await this.files[channel]?.close();
    this.files[channel] = file;
    return mode === "w";
  }
}
