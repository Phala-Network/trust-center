ALTER TABLE "apps" ADD COLUMN "kms_slug" text;--> statement-breakpoint
ALTER TABLE "apps" ADD COLUMN "policy_chain_id" integer;--> statement-breakpoint
ALTER TABLE "apps" ADD COLUMN "policy_contract_address" text;--> statement-breakpoint
ALTER TABLE "apps" ADD COLUMN "flag_public_tcbinfo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "apps" ADD COLUMN "enabled_ssh_access" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "verification_tasks" ADD COLUMN "report_version" integer DEFAULT 1 NOT NULL;