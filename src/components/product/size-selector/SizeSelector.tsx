import { ProductVariant, Size } from "@/interfaces";
import clsx from "clsx";

interface Props {
  selectedSize?: Size;
  variants: ProductVariant[];
  onChange: (size: Size) => void;
}

export const SizeSelector = ({ selectedSize, variants, onChange }: Props) => {
  return (
    <div className="my-5">
      <h3 className="mb-4 font-bold">Available sizes</h3>
      <div className="flex flex-wrap">
        {variants.map(({ size, stock }) => (
          <button
            key={size}
            onClick={() => onChange(size)}
            disabled={stock === 0}
            title={stock === 0 ? "Sold out" : undefined}
            className={clsx("mx-2 text-lg", {
              underline: size === selectedSize,
              "hover:underline": stock > 0,
              "line-through text-muted-foreground cursor-not-allowed": stock === 0,
            })}
          >
            {size}
          </button>
        ))}
      </div>
    </div>
  );
};
