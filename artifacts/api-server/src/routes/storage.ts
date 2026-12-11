import express, { Router, type IRouter, type Request, type Response } from "express";
import { randomUUID } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { Readable } from "stream";
import {
  ObjectStorageService,
  ObjectNotFoundError,
} from "../lib/objectStorage";
import {
  RequestUploadUrlBody,
  RequestUploadUrlResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

const LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), "uploads");
const localContentTypes = new Map<string, string>();

function hasObjectStorageConfig(): boolean {
  return Boolean(process.env.PRIVATE_OBJECT_DIR);
}

router.post(
  "/storage/uploads/request-url",
  async (req: Request, res: Response): Promise<void> => {
    const parsed = RequestUploadUrlBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Missing or invalid upload metadata" });
      return;
    }

    if (hasObjectStorageConfig()) {
      try {
        const uploadURL = await objectStorageService.getObjectEntityUploadURL();
        const objectPath =
          objectStorageService.normalizeObjectEntityPath(uploadURL);

        res.json(
          RequestUploadUrlResponse.parse({
            uploadURL,
            objectPath,
            metadata: parsed.data,
          }),
        );
        return;
      } catch (error) {
        req.log.error({ err: error }, "Error generating GCS upload URL");
        res.status(500).json({ error: "Failed to generate upload URL" });
        return;
      }
    }

    // Local disk fallback when App Storage bucket is not provisioned
    const id = randomUUID();
    const objectPath = `/objects/uploads/${id}`;
    localContentTypes.set(id, parsed.data.contentType);

    const protocol = req.headers["x-forwarded-proto"] || req.protocol || "http";
    const host = req.headers["x-forwarded-host"] || req.get("host");
    const uploadURL = `${protocol}://${host}/api/storage/uploads/direct/${id}`;

    res.json(
      RequestUploadUrlResponse.parse({
        uploadURL,
        objectPath,
        metadata: parsed.data,
      }),
    );
  },
);

router.put(
  "/storage/uploads/direct/:id",
  express.raw({ type: "*/*", limit: "12mb" }),
  async (req: Request, res: Response): Promise<void> => {
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!rawId || !/^[a-f0-9-]+$/i.test(rawId)) {
      res.status(400).json({ error: "Invalid upload id" });
      return;
    }

    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: "Empty upload payload" });
      return;
    }

    await mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
    await writeFile(path.join(LOCAL_UPLOAD_DIR, rawId), body);
    const contentType = req.headers["content-type"];
    if (typeof contentType === "string") {
      localContentTypes.set(rawId, contentType);
    }

    res.status(200).json({ ok: true });
  },
);

router.get(
  "/storage/public-objects/*filePath",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const raw = req.params.filePath;
      const filePath = Array.isArray(raw) ? raw.join("/") : raw;
      const file = await objectStorageService.searchPublicObject(filePath);
      if (!file) {
        res.status(404).json({ error: "File not found" });
        return;
      }

      const response = await objectStorageService.downloadObject(file);
      res.status(response.status);
      response.headers.forEach((value, key) => res.setHeader(key, value));

      if (response.body) {
        const nodeStream = Readable.fromWeb(
          response.body as ReadableStream<Uint8Array>,
        );
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch (error) {
      req.log.error({ err: error }, "Error serving public object");
      res.status(500).json({ error: "Failed to serve public object" });
    }
  },
);

router.get(
  "/storage/objects/*objectPath",
  async (req: Request, res: Response): Promise<void> => {
    const raw = req.params.objectPath;
    const wildcardPath = Array.isArray(raw) ? raw.join("/") : raw;

    if (!hasObjectStorageConfig()) {
      const parts = wildcardPath.split("/");
      const fileId = parts[parts.length - 1];
      if (!fileId || !/^[a-f0-9-]+$/i.test(fileId)) {
        res.status(404).json({ error: "Object not found" });
        return;
      }
      try {
        const bytes = await readFile(path.join(LOCAL_UPLOAD_DIR, fileId));
        res.setHeader(
          "Content-Type",
          localContentTypes.get(fileId) || "image/jpeg",
        );
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.send(bytes);
        return;
      } catch {
        res.status(404).json({ error: "Object not found" });
        return;
      }
    }

    try {
      const fullPath = `/objects/${wildcardPath}`;
      const objectFile = await objectStorageService.getObjectEntityFile(fullPath);

      const response = await objectStorageService.downloadObject(objectFile);
      res.status(response.status);
      response.headers.forEach((value, key) => res.setHeader(key, value));

      if (response.body) {
        const nodeStream = Readable.fromWeb(
          response.body as ReadableStream<Uint8Array>,
        );
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch (error) {
      if (error instanceof ObjectNotFoundError) {
        res.status(404).json({ error: "Object not found" });
        return;
      }
      req.log.error({ err: error }, "Error serving object");
      res.status(500).json({ error: "Failed to serve object" });
    }
  },
);

export default router;
