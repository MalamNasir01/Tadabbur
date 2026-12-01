# Tadabbur speech service on Cloud Run with one NVIDIA L4 GPU. NOT APPLIED without the product
# owner's explicit OK (CLAUDE.md §1). Shared project propabridge-prod (DECISIONS #7).

terraform {
  required_version = ">= 1.7"
  required_providers {
    google = { source = "hashicorp/google", version = "~> 6.0" }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

locals {
  labels = { app = "tadabbur", component = "speech" }
}

resource "google_artifact_registry_repository" "tadabbur" {
  repository_id = "tadabbur"
  format        = "DOCKER"
  location      = var.region
  labels        = local.labels
}

resource "google_service_account" "speech" {
  account_id   = "tadabbur-speech"
  display_name = "Tadabbur speech service (least privilege)"
}

resource "google_secret_manager_secret" "speech_token" {
  secret_id = "tadabbur-speech-token-secret"
  labels    = local.labels
  replication {
    auto {}
  }
}

resource "google_secret_manager_secret" "database_url" {
  secret_id = "tadabbur-speech-database-url"
  labels    = local.labels
  replication {
    auto {}
  }
}

# The speech service can read only its own two secrets.
resource "google_secret_manager_secret_iam_member" "speech_reads" {
  for_each  = { token = google_secret_manager_secret.speech_token.id, db = google_secret_manager_secret.database_url.id }
  secret_id = each.value
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.speech.email}"
}

resource "google_cloud_run_v2_service" "speech" {
  name     = "tadabbur-speech"
  location = var.region
  labels   = local.labels
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    service_account                  = google_service_account.speech.email
    timeout                          = "3600s"
    max_instance_request_concurrency = var.concurrency
    gpu_zonal_redundancy_disabled    = true
    labels                           = local.labels

    scaling {
      min_instance_count = var.min_instances # 0 = no cost while idle
      max_instance_count = var.max_instances
    }

    node_selector {
      accelerator = "nvidia-l4"
    }

    containers {
      image = var.image
      resources {
        limits            = { cpu = "8", memory = "32Gi", "nvidia.com/gpu" = "1" }
        cpu_idle          = false # --no-cpu-throttling
        startup_cpu_boost = true
      }
      ports {
        container_port = 8080
      }
      env {
        name = "SPEECH_TOKEN_SECRET"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.speech_token.secret_id
            version = "latest"
          }
        }
      }
      env {
        name = "DATABASE_URL"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.database_url.secret_id
            version = "latest"
          }
        }
      }
      startup_probe {
        http_get {
          path = "/readyz"
        }
        period_seconds    = 10
        failure_threshold = 30
      }
      liveness_probe {
        http_get {
          path = "/healthz"
        }
      }
    }
  }
  depends_on = [google_secret_manager_secret_iam_member.speech_reads]
}

# Anyone may open the WebSocket; the single-use session token is what authorises a session.
resource "google_cloud_run_v2_service_iam_member" "public" {
  name     = google_cloud_run_v2_service.speech.name
  location = var.region
  role     = "roles/run.invoker"
  member   = "allUsers"
}

output "speech_url" {
  value = google_cloud_run_v2_service.speech.uri
}
