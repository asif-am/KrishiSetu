import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/*
 * Some modules read process.env while they load (Gemini model name, Groq
 * model and timeout, token lifetime). A dotenv call inside a module body runs
 * after those imports, so those values used to fall back to their defaults and
 * the .env value was ignored. This file is imported first, so the .env is in
 * place before any other module loads.
 *
 * dotenv never overrides a value that the host already set, so real deploy
 * settings still win over the file.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, '../../../../.env') });
