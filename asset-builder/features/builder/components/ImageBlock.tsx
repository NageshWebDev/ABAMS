interface ImageBlockProps {
  src: string;
  alt: string;

  objectFit:
    | "cover"
    | "contain"
    | "fill";

  objectPosition: string;

  borderRadius: number;
}

export default function ImageBlock({
  src,
  alt,
  objectFit,
  objectPosition,
  borderRadius,
}: ImageBlockProps) {
  return (
    <img
      src={src}
      alt={alt}
      draggable={false}
      className="h-full w-full"
      style={{
        objectFit,
        objectPosition,
        borderRadius,
      }}
    />
  );
}
