#!/usr/bin/env python3
"""
Agri-Indic-1B RAFT Fine-Tuning Pipeline
========================================
Fine-tunes Llama-3.2-1B-Instruct or Qwen2.5-1.5B-Instruct using
Unsloth and QLoRA on the ICAR RAFT Hindi/Hinglish dataset.

Hardware Requirements:
- Any GPU with >= 6 GB VRAM (RTX 3060, 4060, T4, A100).
- Training time: ~45-90 minutes.

Usage:
    python scripts/train_raft_1b.py --base_model "meta-llama/Llama-3.2-1B-Instruct" --output_dir "models/agri-indic-1b"
"""

import argparse
import os
import torch
from datasets import load_dataset
from unsloth import FastLanguageModel
from trl import SFTTrainer
from transformers import TrainingArguments

def main():
    parser = argparse.ArgumentParser(description="Fine-tune a 1B model with RAFT on Hindi & Hinglish")
    parser.add_argument("--base_model", type=str, default="meta-llama/Llama-3.2-1B-Instruct",
                        help="Base model: 'meta-llama/Llama-3.2-1B-Instruct' or 'Qwen/Qwen2.5-1.5B-Instruct'")
    parser.add_argument("--dataset_path", type=str, default="data/distillation/raft_train.json",
                        help="Path to training dataset JSON")
    parser.add_argument("--eval_path", type=str, default="data/distillation/raft_eval.json",
                        help="Path to evaluation dataset JSON")
    parser.add_argument("--output_dir", type=str, default="models/agri-indic-1b",
                        help="Output directory for checkpoints")
    parser.add_argument("--max_seq_length", type=int, default=2048,
                        help="Max sequence length (2048 handles context + prompt + answer)")
    parser.add_argument("--epochs", type=int, default=3, help="Number of training epochs")
    parser.add_argument("--batch_size", type=int, default=4, help="Per device batch size")
    parser.add_argument("--grad_accum", type=int, default=4, help="Gradient accumulation steps")
    parser.add_argument("--lora_rank", type=int, default=32, help="LoRA rank")
    parser.add_argument("--export_gguf", action="store_true", default=True,
                        help="Export GGUF directly for Ollama")
    args = parser.parse_args()

    print("=" * 60)
    print("      AGRI-INDIC-1B RAFT FINE-TUNING PIPELINE")
    print("=" * 60)
    print(f"Base Model:       {args.base_model}")
    print(f"Dataset Path:     {args.dataset_path}")
    print(f"Max Sequence Len: {args.max_seq_length}")
    print(f"LoRA Rank:        {args.lora_rank}")
    print(f"Target Epochs:    {args.epochs}")
    print("=" * 60)

    # 1. Load Model and Tokenizer via Unsloth (4-bit QLoRA)
    print("\n[1/4] Loading base model into 4-bit precision...")
    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=args.base_model,
        max_seq_length=args.max_seq_length,
        dtype=None,  # Auto-detection (float16 / bfloat16)
        load_in_4bit=True,
    )

    # 2. Add LoRA Adapters
    print("\n[2/4] Setting up LoRA adapters on attention and MLP projections...")
    model = FastLanguageModel.get_peft_model(
        model,
        r=args.lora_rank,
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj",
                        "gate_proj", "up_proj", "down_proj"],
        lora_alpha=args.lora_rank * 2,
        lora_dropout=0,
        bias="none",
        use_gradient_checkpointing="unsloth",
        random_state=42,
    )

    # 3. Format Dataset for ChatML / Alpaca
    print(f"\n[3/4] Formatting dataset from {args.dataset_path}...")
    def formatting_prompts_func(examples):
        instructions = examples["instruction"]
        inputs = examples["input"]
        outputs = examples["output"]
        texts = []
        for instruction, inp, output in zip(instructions, inputs, outputs):
            # Standard Alpaca / ChatML prompt template
            text = f"<|im_start|>system\n{instruction}<|im_end|>\n<|im_start|>user\n{inp}<|im_end|>\n<|im_start|>assistant\n{output}<|im_end|>"
            texts.append(text)
        return {"text": texts}

    raw_dataset = load_dataset("json", data_files={"train": args.dataset_path, "eval": args.eval_path})
    formatted_train = raw_dataset["train"].map(formatting_prompts_func, batched=True)
    formatted_eval = raw_dataset["eval"].map(formatting_prompts_func, batched=True)
    print(f"Loaded {len(formatted_train)} training samples and {len(formatted_eval)} eval samples.")

    # 4. Train with SFTTrainer
    print("\n[4/4] Starting SFT training...")
    trainer = SFTTrainer(
        model=model,
        tokenizer=tokenizer,
        train_dataset=formatted_train,
        eval_dataset=formatted_eval,
        dataset_text_field="text",
        max_seq_length=args.max_seq_length,
        dataset_num_proc=2,
        packing=False,
        args=TrainingArguments(
            per_device_train_batch_size=args.batch_size,
            gradient_accumulation_steps=args.grad_accum,
            warmup_ratio=0.05,
            num_train_epochs=args.epochs,
            learning_rate=2e-4,
            fp16=not torch.cuda.is_bf16_supported(),
            bf16=torch.cuda.is_bf16_supported(),
            logging_steps=10,
            evaluation_strategy="steps",
            eval_steps=50,
            save_strategy="steps",
            save_steps=100,
            output_dir=args.output_dir,
            optim="adamw_8bit",
            weight_decay=0.01,
            lr_scheduler_type="cosine",
            seed=42,
        ),
    )

    trainer_stats = trainer.train()
    print("\nTraining completed successfully!")
    print(f"Total training time: {trainer_stats.metrics.get('train_runtime', 0):.2f} seconds")

    # 5. Export directly to GGUF for Ollama
    if args.export_gguf:
        print("\nExporting directly to GGUF (Q4_K_M) for Ollama...")
        os.makedirs(args.output_dir, exist_ok=True)
        model.save_pretrained_gguf(
            args.output_dir,
            tokenizer,
            quantization_method="q4_k_m"
        )
        print(f"GGUF exported to {args.output_dir}/")
        print("\nTo run in Ollama:")
        print(f"  ollama create agri-indic-1b -f models/Modelfile.raft-1b")
        print(f"  ollama run agri-indic-1b")

if __name__ == "__main__":
    main()
