# Setup

The workflow uses Kaggle username `ausreyner`. Add a Kaggle API key as the GitHub Actions secret `KAGGLE_KEY` in:
https://github.com/FRFR-FR/GITHUB-AI-STUDIO-/settings/secrets/actions

Create the key in Kaggle Account settings → API → Create New Token. Save the key value only. Never commit credentials.

The LTX-Video model weights are downloaded from the public Hugging Face Hub. Accept any model terms shown on the LTX-Video model page if required. No paid Hugging Face endpoint is used.

## Smoke test

Start with one image-to-video run using `assets/reference_frame.jpg.b64`, then one text-to-video run. Each output is a 5-second, 832×480, 24 fps MP4.

## Replacing the reference

Replace the single-line Base64 content in `assets/reference_frame.jpg.b64` with the Base64 encoding of another 16:9 JPG image. The GitHub repository is public; do not upload private or sensitive images.

Kaggle's free GPU capacity and account quotas are limited and may queue or run out. This workflow does not bypass provider limits.

The Kaggle kernel metadata requests the NVIDIA Tesla T4 GPU shape. Availability and quota remain subject to Kaggle free-tier limits.
