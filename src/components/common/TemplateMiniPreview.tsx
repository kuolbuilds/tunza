import { StoreTemplateId } from '../../types/tunza';

interface TemplateMiniPreviewProps {
  templateId: StoreTemplateId;
}

export function TemplateMiniPreview({ templateId }: TemplateMiniPreviewProps) {
  return (
    <div
      className="w-full aspect-[16/10] bg-white dark:bg-[#111111] border border-[#E5E5E5] dark:border-[#262626] rounded-xl p-2.5 flex flex-col justify-between overflow-hidden select-none"
      aria-hidden="true"
    >
      {templateId === 'minimal' && (
        <>
          <div className="flex flex-col items-center gap-1 pt-0.5 border-b border-[#E5E5E5] dark:border-[#262626] pb-1.5">
            <div className="w-10 h-1.5 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-0.5 rounded-full bg-[#D4D4D4] dark:bg-[#404040]" />
              <div className="w-4 h-0.5 rounded-full bg-[#D4D4D4] dark:bg-[#404040]" />
              <div className="w-4 h-0.5 rounded-full bg-[#D4D4D4] dark:bg-[#404040]" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5 flex-1 pt-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex flex-col gap-1">
                <div className="flex-1 rounded-md bg-[#F2F2F4] dark:bg-[#1D1D20] border border-[#E5E5E5]/70 dark:border-[#262626]" />
                <div className="w-3/4 h-1 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
                <div className="w-1/2 h-0.5 rounded-full bg-[#A3A3A3]" />
              </div>
            ))}
          </div>
        </>
      )}

      {templateId === 'modern' && (
        <>
          <div className="flex items-center justify-between border-b border-[#E5E5E5] dark:border-[#262626] pb-1">
            <div className="w-8 h-1.5 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
            <div className="w-8 h-1.5 rounded-full bg-[#E5E5E5] dark:bg-[#2E2E32]" />
          </div>
          <div className="grid grid-cols-12 gap-1.5 my-1.5">
            <div className="col-span-5 rounded-md bg-[#F5F5F7] dark:bg-[#1C1C1E] p-1.5 flex flex-col justify-center gap-1">
              <div className="w-full h-1.5 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
              <div className="w-2/3 h-1 rounded-full bg-[#A3A3A3]" />
              <div className="w-5 h-1.5 rounded-full bg-[#111111] dark:bg-[#FAFAFA] mt-0.5" />
            </div>
            <div className="col-span-7 rounded-md bg-[#E5E5E5] dark:bg-[#262626] h-10" />
          </div>
          <div className="grid grid-cols-3 gap-1.5 flex-1">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="rounded-md border border-[#E5E5E5] dark:border-[#262626] p-1 flex flex-col justify-between"
              >
                <div className="flex-1 rounded-xs bg-[#F2F2F4] dark:bg-[#1D1D20]" />
                <div className="w-full h-1 rounded-full bg-[#111111] dark:bg-[#FAFAFA] mt-1" />
              </div>
            ))}
          </div>
        </>
      )}

      {templateId === 'boutique' && (
        <>
          <div className="rounded-md bg-[#111111] dark:bg-[#262626] p-2 flex flex-col justify-end h-11">
            <div className="w-10 h-1.5 rounded-full bg-white dark:bg-[#FAFAFA]" />
            <div className="w-6 h-0.5 rounded-full bg-white/50 mt-1" />
          </div>
          <div className="grid grid-cols-12 gap-2 flex-1 pt-2 items-center">
            <div className="col-span-7 h-full rounded-md bg-[#F2F2F4] dark:bg-[#1D1D20] border border-[#E5E5E5]/70 dark:border-[#262626]" />
            <div className="col-span-5 space-y-1">
              <div className="w-2/3 h-0.5 rounded-full bg-[#A3A3A3]" />
              <div className="w-full h-1.5 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
              <div className="w-4/5 h-0.5 rounded-full bg-[#A3A3A3]" />
              <div className="w-7 h-2 rounded-sm border border-[#111111] dark:border-[#FAFAFA] mt-1" />
            </div>
          </div>
        </>
      )}

      {templateId === 'market' && (
        <>
          <div className="space-y-1 pb-1 border-b border-[#E5E5E5] dark:border-[#262626]">
            <div className="flex items-center gap-1.5">
              <div className="w-6 h-1.5 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
              <div className="flex-1 h-2 rounded-full bg-[#F2F2F4] dark:bg-[#1D1D20]" />
              <div className="w-5 h-2 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
            </div>
            <div className="flex items-center gap-1">
              <div className="w-5 h-1 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
              <div className="w-5 h-1 rounded-full bg-[#E5E5E5] dark:bg-[#2E2E32]" />
              <div className="w-5 h-1 rounded-full bg-[#E5E5E5] dark:bg-[#2E2E32]" />
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1 flex-1 pt-1.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="rounded-md border border-[#E5E5E5] dark:border-[#262626] p-1 flex flex-col justify-between"
              >
                <div className="flex-1 rounded-xs bg-[#F2F2F4] dark:bg-[#1D1D20]" />
                <div className="space-y-0.5 mt-1">
                  <div className="w-full h-1 rounded-full bg-[#111111] dark:bg-[#FAFAFA]" />
                  <div className="w-2/3 h-0.5 rounded-full bg-[#A3A3A3]" />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
