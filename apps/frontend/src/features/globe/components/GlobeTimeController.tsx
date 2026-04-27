"use client";

import { Play, Calendar as CalendarIcon } from "lucide-react";
import { useState } from "react";
import { format, differenceInDays, addDays, startOfDay } from "date-fns";
import { Slider } from "@/components/ui/form/slider";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/overlay/popover";
import { ModeSwitchingCalendar } from "./ModeSwitchingCalendar";

const START_DATE = new Date(2020, 0, 1); // Jan 1, 2020

export default function GlobeTimeController() {
  const [showSlider, setShowSlider] = useState(false);
  const [date, setDate] = useState<Date>(startOfDay(new Date()));

  // Calculate day difference for slider range
  const endDate = startOfDay(new Date());
  const totalDays = Math.max(1, differenceInDays(endDate, START_DATE));

  // Bound the current selected date difference between 0 and totalDays
  const rawSliderDays = differenceInDays(date, START_DATE);
  const sliderValue = Math.max(0, Math.min(totalDays, rawSliderDays));

  const handleSliderChange = (val: number[]) => {
    setDate(addDays(START_DATE, val[0]));
  };

  return (
    <div className="absolute top-24 left-6 right-6 z-50 flex items-center h-14 pointer-events-none">
      {/* Control Panel */}
      <div className="pointer-events-auto flex h-full shrink-0 items-center rounded-full border border-white/24 bg-card/75 p-1 shadow-lg backdrop-blur-md">
        {/* Date Display */}
        <span className="min-w-[120px] whitespace-nowrap px-4 text-center text-sm font-medium text-foreground">
          {format(date, "yyyy. M. d.")}
        </span>

        {/* Calendar Trigger */}
        <Popover>
          <PopoverTrigger asChild>
            <button className="rounded-full p-2.5 text-muted-foreground transition-all outline-none hover:bg-accent/60 hover:text-foreground focus:ring-2 focus:ring-ring/40">
              <CalendarIcon className="w-4 h-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            className="w-auto p-0 border-none shadow-2xl rounded-xl"
            align="start"
            sideOffset={10}
          >
            <ModeSwitchingCalendar date={date} setDate={setDate} />
          </PopoverContent>
        </Popover>

        {/* Divider */}
        <div className="mx-1 h-5 w-px bg-border"></div>

        {/* Play Button */}
        <button
          className="rounded-full p-2.5 text-muted-foreground transition-all outline-none hover:bg-accent/60 hover:text-foreground focus:ring-2 focus:ring-ring/40"
          onClick={() => setShowSlider(!showSlider)}
        >
          <Play className="w-4 h-4" fill="currentColor" />
        </button>
      </div>

      {/* Inline Exploding Slider */}
      <div
        className={`overflow-hidden transition-[max-width,opacity,margin] duration-500 ease-in-out h-full flex items-center pointer-events-auto ${
          showSlider
            ? "max-w-5xl opacity-100 ml-3 flex-1"
            : "max-w-0 opacity-0 ml-0"
        }`}
      >
        <div className="flex h-full w-full min-w-[300px] items-center rounded-full border border-white/24 bg-card/75 px-4 shadow-lg backdrop-blur-md">
          <Slider
            value={[sliderValue]}
            onValueChange={handleSliderChange}
            max={totalDays}
            min={0}
            step={1}
            className="w-full h-full flex items-center"
          />
        </div>
      </div>
    </div>
  );
}
