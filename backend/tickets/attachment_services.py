import io
import warnings
from pathlib import Path

from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_OUTPUT_BYTES = 5 * 1024 * 1024
MAX_IMAGE_DIMENSION = 4096
MAX_IMAGE_PIXELS = 16_000_000
FORMAT_EXTENSIONS = {'JPEG': 'jpg', 'PNG': 'png', 'WEBP': 'webp'}


def sanitize_image(
    upload,
    *,
    max_input_bytes=MAX_UPLOAD_BYTES,
    max_output_bytes=MAX_OUTPUT_BYTES,
    max_dimension=MAX_IMAGE_DIMENSION,
    max_pixels=MAX_IMAGE_PIXELS,
):
    """Decode one allowed raster, constrain it, and return metadata-free pixels."""
    if upload.size <= 0 or upload.size > max_input_bytes:
        raise ValidationError(f'Image must be between 1 byte and {max_input_bytes // (1024 * 1024)} MiB.')
    try:
        upload.seek(0)
        with warnings.catch_warnings():
            warnings.simplefilter('error', Image.DecompressionBombWarning)
            with Image.open(upload) as probe:
                image_format = probe.format
                width, height = probe.size
                frames = getattr(probe, 'n_frames', 1)
                if image_format not in FORMAT_EXTENSIONS:
                    raise ValidationError('Only JPEG, PNG, and WebP images are allowed.')
                if getattr(probe, 'is_animated', frames > 1) or frames != 1:
                    raise ValidationError('Animated images are not allowed.')
                if width > max_dimension or height > max_dimension or width * height > max_pixels:
                    raise ValidationError(
                        f'Image dimensions exceed {max_dimension} pixels per side or {max_pixels:,} total pixels.'
                    )
                probe.verify()
            upload.seek(0)
            with Image.open(upload) as decoded:
                decoded.load()
                image = ImageOps.exif_transpose(decoded)
                if image_format == 'JPEG':
                    if image.mode not in ('RGB', 'L'):
                        image = image.convert('RGB')
                elif image.mode not in ('RGB', 'RGBA'):
                    image = image.convert('RGBA' if 'transparency' in image.info else 'RGB')
                output = io.BytesIO()
                save_options = {'format': image_format}
                if image_format == 'JPEG':
                    save_options.update(quality=88, optimize=True)
                elif image_format == 'PNG':
                    save_options.update(optimize=True)
                else:
                    save_options.update(quality=88, method=4)
                image.save(output, **save_options)
    except ValidationError:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise ValidationError('The uploaded file is not a valid supported image.') from exc
    if output.tell() > max_output_bytes:
        raise ValidationError(f'Sanitized image exceeds the {max_output_bytes // (1024 * 1024)} MiB storage limit.')
    extension = FORMAT_EXTENSIONS[image_format]
    return ContentFile(output.getvalue(), name=f'upload.{extension}'), output.tell()


def allowed_content_type(file_or_attachment):
    """Return the safe MIME type for an ImageFieldFile or attachment model."""
    image = getattr(file_or_attachment, 'image', file_or_attachment)
    return {
        '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
        '.png': 'image/png', '.webp': 'image/webp',
    }.get(Path(image.name).suffix.lower(), 'application/octet-stream')
