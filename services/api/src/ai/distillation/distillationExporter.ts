import fs from 'fs';
import path from 'path';
import { distillationStore } from './distillationStore.js';

export interface AlpacaSample {
  instruction: string;
  input: string;
  output: string;
}

export function exportDistillationToAlpaca(outputPath?: string): {
  count: number;
  filePath: string;
} {
  const pairs = distillationStore.getAll();
  const exportDir = path.resolve(process.cwd(), 'data', 'distillation');
  const targetFile = outputPath || path.join(exportDir, 'alpaca_finetune.json');

  if (!fs.existsSync(exportDir)) {
    fs.mkdirSync(exportDir, { recursive: true });
  }

  const alpacaDataset: AlpacaSample[] = pairs.map((pair) => ({
    instruction:
      'You are Farm AI, an experienced Indian farm scientist. Provide accurate, safe, dosage-conscious, and empathetic advice to Indian farmers in their local language.',
    input: `Language: ${pair.language}\nCrop: ${pair.crop || 'General'}\nFarmer Question: ${pair.prompt}`,
    output: pair.cloudResponse,
  }));

  fs.writeFileSync(targetFile, JSON.stringify(alpacaDataset, null, 2), 'utf8');
  console.log(`[DistillationExporter] Exported ${alpacaDataset.length} golden teacher samples to ${targetFile}`);

  return {
    count: alpacaDataset.length,
    filePath: targetFile,
  };
}

export function generateOllamaDistilledModelfile(baseModel = 'agri-edge-1.5b:latest'): string {
  const pairs = distillationStore.getAll().slice(0, 3);
  const exemplarsText = pairs
    .map(
      (p, i) =>
        `### Example ${i + 1} (${p.crop || 'Crop'} - ${p.language.toUpperCase()}):\nFarmer: ${p.prompt}\nFarm AI Expert: ${p.cloudResponse}\n`
    )
    .join('\n');

  const modelfileContent = `FROM ${baseModel}

PARAMETER temperature 0.2
PARAMETER top_p 0.9
PARAMETER stop "<|im_end|>"
PARAMETER stop "FARMER:"

SYSTEM """You are Farm AI, an expert farm scientist serving Indian rural farmers.
Always give precise fertilizer dosages (e.g. kg/acre), clear irrigation intervals, and verified pesticide chemical names.
Respond in the farmer's language with utmost respect (e.g., 'किसान भाई', 'কৃষক বন্ধু').

Here are verified golden answers from the Cloud Teacher:
${exemplarsText}
"""
`;

  const exportPath = path.resolve(process.cwd(), 'data', 'distillation', 'Modelfile.distilled');
  fs.writeFileSync(exportPath, modelfileContent, 'utf8');
  console.log(`[DistillationExporter] Generated Ollama Modelfile at ${exportPath}`);
  return exportPath;
}
