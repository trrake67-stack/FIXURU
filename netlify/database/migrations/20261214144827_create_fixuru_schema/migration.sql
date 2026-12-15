CREATE TABLE "complaint_history" (
	"id" text PRIMARY KEY,
	"complaint_id" text NOT NULL,
	"actor_name" text NOT NULL,
	"actor_role" text NOT NULL,
	"status" text NOT NULL,
	"note" text NOT NULL,
	"photo_data_url" text,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complaint_votes" (
	"complaint_id" text,
	"user_id" text,
	"vote" text NOT NULL,
	"created_at" text NOT NULL,
	CONSTRAINT "complaint_votes_pkey" PRIMARY KEY("complaint_id","user_id"),
	CONSTRAINT "complaint_votes_vote_check" CHECK ("vote" in ('yes', 'no'))
);
--> statement-breakpoint
CREATE TABLE "complaints" (
	"id" text PRIMARY KEY,
	"reference" text NOT NULL UNIQUE,
	"citizen_id" text NOT NULL,
	"citizen_name" text NOT NULL,
	"citizen_email" text NOT NULL,
	"citizen_phone" text,
	"category" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"address" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"ward_no" text,
	"ward_name" text,
	"status" text NOT NULL,
	"department_id" text,
	"department_name" text,
	"assigned_team_id" text,
	"assigned_team_name" text,
	"assigned_worker_id" text,
	"assigned_worker_name" text,
	"photo_data_url" text,
	"completion_photo_url" text,
	"completion_note" text,
	"classification_reason" text,
	"classification_confidence" double precision,
	"yes_votes" integer DEFAULT 0 NOT NULL,
	"no_votes" integer DEFAULT 0 NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL,
	"resolved_at" text
);
--> statement-breakpoint
CREATE TABLE "meta_flags" (
	"key" text PRIMARY KEY,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"complaint_id" text,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"read_at" text,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "otp_codes" (
	"id" text PRIMARY KEY,
	"email" text NOT NULL,
	"account_type" text NOT NULL,
	"mode" text NOT NULL,
	"code_hash" text NOT NULL,
	"code_salt" text NOT NULL,
	"payload_json" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires_at" text NOT NULL,
	"used_at" text,
	"created_at" text NOT NULL,
	CONSTRAINT "otp_account_type_check" CHECK ("account_type" in ('citizen', 'staff')),
	CONSTRAINT "otp_mode_check" CHECK ("mode" in ('signIn', 'signUp'))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"expires_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"team_id" text,
	"user_id" text,
	CONSTRAINT "team_members_pkey" PRIMARY KEY("team_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"department_id" text NOT NULL,
	"ward_no" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY,
	"role" text NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"phone" text,
	"department_id" text,
	"ward_no" text,
	"password_hash" text,
	"password_salt" text,
	"created_at" text NOT NULL,
	CONSTRAINT "users_role_check" CHECK ("role" in ('citizen', 'worker', 'admin'))
);
--> statement-breakpoint
CREATE INDEX "complaint_history_complaint_idx" ON "complaint_history" ("complaint_id");--> statement-breakpoint
CREATE INDEX "notifications_user_idx" ON "notifications" ("user_id");--> statement-breakpoint
CREATE INDEX "otp_email_account_created_idx" ON "otp_codes" ("email","account_type","created_at");--> statement-breakpoint
ALTER TABLE "complaint_history" ADD CONSTRAINT "complaint_history_complaint_id_complaints_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaints"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "complaint_votes" ADD CONSTRAINT "complaint_votes_complaint_id_complaints_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaints"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_id_teams_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;