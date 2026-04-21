import { useEffect, useState } from "react";

type Size = {
  width: number;
  height: number;
};

export function useResize() {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });

  useEffect(() => {
    const update = () => {
      setSize({ width: window.innerWidth, height: window.innerHeight });
    };

    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return size;
}
