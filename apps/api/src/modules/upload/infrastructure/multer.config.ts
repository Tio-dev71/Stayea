import { randomUUID } from 'node:crypto'
import path from 'node:path'

import { HttpException, HttpStatus } from '@nestjs/common'
import { diskStorage } from 'multer'

import { ALLOWED_EXTENSIONS, ALLOWED_MIME_TYPES, MAX_FILE_SIZE, UPLOAD_DIR } from '@/modules/upload/upload.constants'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const multerConfig: Record<string, any> = {
  storage: diskStorage({
    destination: UPLOAD_DIR,
    filename: (
      _req: unknown,
      file: Express.Multer.File,
      cb: (error: Error | null, filename: string) => void,
    ) => {
      const ext = path.extname(file.originalname).toLowerCase()
      cb(null, `${randomUUID()}${ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin'}`)
    },
  }),
  limits: {
    fileSize: MAX_FILE_SIZE,
  },
  fileFilter: (
    _req: unknown,
    file: Express.Multer.File,
    cb: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    const ext = path.extname(file.originalname).toLowerCase()
    if (ALLOWED_MIME_TYPES.test(file.mimetype) && ALLOWED_EXTENSIONS.has(ext)) {
      cb(null, true)
    } else {
      cb(
        new HttpException(
          `Unsupported file type: ${file.mimetype}. Allowed: JPG, PNG, WebP, GIF, PDF`,
          HttpStatus.UNPROCESSABLE_ENTITY,
        ),
        false,
      )
    }
  },
}
