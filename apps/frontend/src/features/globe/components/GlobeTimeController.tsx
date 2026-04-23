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
      <div className="flex bg-black/40 backdrop-blur-md rounded-full border border-white/10 p-1 items-center h-full shadow-lg pointer-events-auto shrink-0">
        {/* Date Display */}
        <span className="px-4 text-white/90 text-sm font-medium whitespace-nowrap min-w-[120px] text-center">
          {format(date, "yyyy. M. d.")}
        </span>

        {/* Calendar Trigger */}
        <Popover>
          <PopoverTrigger asChild>
            <button className="p-2.5 text-white/80 hover:text-white hover:bg-white/10 rounded-full transition-all outline-none focus:ring-2 focus:ring-white/20">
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
        <div className="w-px h-5 bg-white/20 mx-1"></div>

        {/* Play Button */}
        <button
          className="p-2.5 text-white/80 hover:text-white hover:bg-white/10 rounded-full transition-all outline-none focus:ring-2 focus:ring-white/20"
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
        <div className="flex w-full min-w-[300px] items-center bg-black/40 backdrop-blur-md rounded-full border border-white/10 px-4 h-full shadow-lg">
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
