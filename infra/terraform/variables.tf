variable "project_id" {
  type    = string
  default = "studio-6084005125-75144" # propabridge-prod (shared, DECISIONS #7)
}

variable "region" {
  type    = string
  default = "europe-west1" # L4 GPUs available (DECISIONS #3)
}

variable "image" {
  type        = string
  description = "europe-west1-docker.pkg.dev/<project>/tadabbur/speech:<tag>"
}

variable "min_instances" {
  type    = number
  default = 0
}

variable "max_instances" {
  type    = number
  default = 2
}

variable "concurrency" {
  type    = number
  default = 4 # tune with ml/eval latency runs on the L4
}
