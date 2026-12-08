/* eslint-disable react-hooks/set-state-in-effect */

// ==========================================
// SuratDateTracker.tsx
//
// Tracking surat berdasarkan tanggal pengajuan.
//
// Status generic:
// pending
// in_progress
// approved
// rejected
//
// Workflow tampilan (sama dengan daftar Surat Saya):
// Diajukan -> RT -> Desa -> Terbit (+ Unggah hasil -> Verifikasi untuk
// formulir pelayanan).
// ==========================================

import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

import { Calendar, Check, ChevronLeft, ChevronRight, Clock, FileText, X } from 'lucide-react'

import { PdfCanvasPreview } from '@/features/cetak-surat/components/PdfCanvasPreview'
import { LetterValidityNote } from '@/features/surat/components/LetterValidityNote'
import { StatusBadge } from '@/components/ui/StatusBadge'

import { SURAT_STATUS } from '@/constants/suratStatus'
import { DATA_ONLY_RESULT_NOTE, producesLetter } from '@/features/cetak-surat/utils/letterDocuments'

import { useLetters } from '@/features/surat/hooks/useLetters'
import { useLetterReapply } from '@/features/surat/hooks/useLetterReapply'
import { getLetterProgress, getStageState } from '@/features/surat/utils/letterProgress'
import { HAL_PENGAJUAN_SURAT } from '@/lib/constants/routes'
import type { Id, LetterListItem } from '@/types'

// ==========================================
// TRACKING STEPPER
// Jalur tahapan sama dengan daftar Surat Saya (getLetterProgress):
// Diajukan -> RT -> Desa -> Terbit, ditambah Unggah hasil -> Verifikasi
// untuk formulir pelayanan. Posisi diambil dari penyetuju yang sedang
// memegang surat, bukan dari nomor urut tahap saja.
// ==========================================

function TrackingStepper({ surat }: { surat: LetterListItem }) {
  const progress = getLetterProgress(surat)
  const lastIndex = progress.stages.length - 1

  return (
    <div className="sid-tracker-scroll">
      <ol className="sid-tracker-stepper" aria-label="Tahapan surat">
        {progress.stages.map((label, index) => {
          const state = getStageState(index, progress)

          let circleContent: ReactNode = index + 1

          if (state === 'rejected') circleContent = <X size={15} strokeWidth={2.5} />
          else if (state === 'done') circleContent = <Check size={15} strokeWidth={2.5} />
          else if (state === 'current') circleContent = <Clock size={15} />

          const circleState = state === 'upcoming' ? 'waiting' : state

          return (
            <li
              key={label}
              className="sid-tracker-step"
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <div className="sid-tracker-node">
                <div className={`sid-tracker-circle sid-tracker-circle-${circleState}`}>
                  {circleContent}
                </div>

                {index < lastIndex && (
                  <div
                    className={`sid-tracker-line${index < progress.current ? ' sid-tracker-line-done' : ''}`}
                  />
                )}
              </div>

              <div className="sid-tracker-label-wrapper">
                <span className={`sid-tracker-label sid-tracker-label-${circleState}`}>
                  {label}
                </span>
              </div>
            </li>
          )
        })}
      </ol>

      {progress.rejected ? (
        <RejectionReason surat={surat} stage={progress.stages[progress.current]} />
      ) : (
        <p className={`sid-tracker-message is-${progress.tone}`}>{progress.message}</p>
      )}
    </div>
  )
}

// ==========================================
// REJECTION REASON
// Menggantikan kalimat posisi surat: alasan penolakan langsung tampil di
// bawah tahapan, tanpa perlu membuka detail surat.
// ==========================================

function RejectionReason({ surat, stage }: { surat: LetterListItem; stage: string }) {
  const reason = surat?.rejection_reason || 'Tidak ada catatan penolakan.'

  return (
    <div className="sid-date-tracker-rejection" role="note">
      <p className="sid-date-tracker-rejection-title">Ditolak di tahap {stage}</p>

      <p className="sid-date-tracker-rejection-content">
        <span className="sid-date-tracker-rejection-label">Alasan: </span>
        <span>{reason}</span>
      </p>
    </div>
  )
}

// ==========================================
// STATUS PREVIEW PDF
// ==========================================

const canPreviewSurat = (status: string) => status === SURAT_STATUS.APPROVED

// ==========================================
// PREVIEW PDF
// ==========================================

function SuratPreview({
  suratId,
  status,
  isExpired = false,
}: {
  suratId: Id
  status: string
  isExpired?: boolean
}) {
  const [showPreview, setShowPreview] = useState(false)

  // Surat kedaluwarsa tinggal riwayat: tombol tetap tampil tetapi nonaktif.
  const expired = canPreviewSurat(status) && isExpired
  const canPreview = canPreviewSurat(status) && !expired

  useEffect(() => {
    setShowPreview(false)
  }, [suratId])

  return (
    <div className="sid-date-tracker-preview">
      <button
        type="button"
        disabled={!canPreview}
        title={expired ? 'Masa berlaku surat telah habis' : undefined}
        onClick={() => {
          if (!canPreview) {
            return
          }

          setShowPreview((prev) => !prev)
        }}
        className={`sid-date-tracker-preview-action${
          !canPreview ? ' sid-date-tracker-preview-action-disabled' : ''
        }`}
      >
        <FileText className="sid-date-tracker-preview-icon" />

        {canPreview
          ? showPreview
            ? 'Sembunyikan Pratinjau Surat'
            : 'Lihat Pratinjau Surat'
          : expired
            ? 'Lihat Pratinjau Surat'
            : 'Pratinjau tersedia setelah disetujui'}
      </button>

      {/* Canvas, bukan <img>: tidak ada gambar yang bisa disimpan lewat klik kanan. */}
      {showPreview && canPreview && <PdfCanvasPreview surat={{ id: suratId }} />}
    </div>
  )
}

// ==========================================
// HELPER FILTER TANGGAL
// ==========================================

// Di atas jumlah ini titik navigasi tidak lagi berguna; penghitung
// "Surat X dari Y" dan tombol panah sudah cukup.
const MAX_DOTS = 10

// Awal dan akhir hari YYYY-MM-DD menurut zona waktu perangkat, sebagai
// waktu ISO, supaya server menyaring tanggal lokal dengan tepat.
function localDayRange(dateString: string) {
  const [year, month, day] = dateString.split('-').map(Number)

  return {
    submittedFrom: new Date(year, month - 1, day, 0, 0, 0, 0).toISOString(),
    submittedTo: new Date(year, month - 1, day, 23, 59, 59, 999).toISOString(),
  }
}

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function SuratDateTracker() {
  const navigate = useNavigate()
  const [selectedDate, setSelectedDate] = useState('')

  const [slideIndex, setSlideIndex] = useState(0)

  // Satu slide = satu surat = satu halaman di server, sehingga seluruh
  // surat bisa digeser tanpa batas jumlah dan tiap perpindahan hanya
  // mengambil satu baris.
  const { letters, meta, loading } = useLetters({
    page: slideIndex + 1,
    perPage: 1,
    ...(selectedDate ? localDayRange(selectedDate) : {}),
  })

  const totalLetters = meta.total

  const dateInputRef = useRef<HTMLInputElement>(null)

  // ==========================================
  // JAGA SLIDE INDEX
  // (jumlah surat bisa berkurang, mis. setelah surat dihapus)
  // ==========================================

  useEffect(() => {
    if (!loading && slideIndex > 0 && slideIndex >= totalLetters) {
      setSlideIndex(Math.max(0, totalLetters - 1))
    }
  }, [loading, totalLetters, slideIndex])

  // ==========================================
  // FILTER TANGGAL
  // ==========================================

  const handleDateChange = (e: ChangeEvent<HTMLInputElement>) => {
    setSelectedDate(e.target.value)

    setSlideIndex(0)
  }

  const clearDateFilter = () => {
    setSelectedDate('')
    setSlideIndex(0)
  }

  const openCalendar = () => {
    dateInputRef.current?.showPicker?.()
  }

  // ==========================================
  // SURAT AKTIF
  // ==========================================

  const activeSurat = letters[0]

  // Surat kedaluwarsa: pintasan ke form pengajuan jenis surat yang sama.
  const reapply = useLetterReapply(activeSurat, (code) =>
    navigate(`${HAL_PENGAJUAN_SURAT}/${encodeURIComponent(code)}`),
  )

  // ==========================================
  // FORMAT TANGGAL
  // ==========================================

  const formattedSelectedDate = selectedDate
    ? new Date(`${selectedDate}T00:00:00`).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null

  // ==========================================
  // UI
  // ==========================================

  return (
    <div className="sid-date-tracker">
      {/* FILTER TANGGAL */}

      <div className="sid-date-tracker-filter">
        <button type="button" onClick={openCalendar} className="sid-date-tracker-calendar-button">
          <div className="sid-date-tracker-calendar-label">
            <Calendar size={16} strokeWidth={1.8} className="sid-date-tracker-calendar-icon" />

            <span>{formattedSelectedDate ?? 'Pilih tanggal'}</span>
          </div>

          <span className="sid-date-tracker-calendar-action">
            {selectedDate ? 'Ubah' : 'Pilih'}
          </span>
        </button>

        {selectedDate && (
          <button type="button" onClick={clearDateFilter} className="sid-date-tracker-clear-button">
            Semua
          </button>
        )}

        <input
          ref={dateInputRef}
          type="date"
          value={selectedDate}
          onChange={handleDateChange}
          className="sid-date-tracker-date-input"
        />
      </div>

      {/* DATA SURAT */}

      {loading ? (
        <p className="sid-date-tracker-empty">Memuat data surat...</p>
      ) : totalLetters === 0 ? (
        <p className="sid-date-tracker-empty">
          {selectedDate ? 'Belum ada surat pada tanggal ini.' : 'Belum ada permohonan surat.'}
        </p>
      ) : (
        <>
          {/* HEADER SURAT */}

          <div className="sid-date-tracker-header">
            <button
              type="button"
              onClick={() => setSlideIndex((index) => Math.max(0, index - 1))}
              disabled={slideIndex === 0}
              aria-label="Surat sebelumnya"
              className="sid-date-tracker-nav-button"
            >
              <ChevronLeft size={17} strokeWidth={1.8} />
            </button>

            <div className="sid-date-tracker-header-info">
              <p className="sid-date-tracker-letter-type">
                {activeSurat?.letter_type?.name ?? '-'}
              </p>

              <p className="sid-date-tracker-letter-number">
                Surat {slideIndex + 1} dari {totalLetters}
                {' · '}
                {activeSurat?.letter_number ? `No. ${activeSurat.letter_number}` : 'Belum bernomor'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSlideIndex((index) => Math.min(totalLetters - 1, index + 1))}
              disabled={slideIndex >= totalLetters - 1}
              aria-label="Surat berikutnya"
              className="sid-date-tracker-nav-button"
            >
              <ChevronRight size={17} strokeWidth={1.8} />
            </button>
          </div>

          {/* STATUS */}

          <div className="sid-tracker-status">
            <StatusBadge status={activeSurat?.status} />
          </div>

          {/* TRACKING */}

          <TrackingStepper surat={activeSurat} />

          {/* DOT SLIDER */}

          {totalLetters > 1 && totalLetters <= MAX_DOTS && (
            <div className="sid-date-tracker-dots">
              {Array.from({ length: totalLetters }, (_, index) => (
                <button
                  type="button"
                  key={index}
                  onClick={() => setSlideIndex(index)}
                  aria-label={`Pilih surat ${index + 1}`}
                  className={`sid-date-tracker-dot${index === slideIndex ? ' active' : ''}`}
                />
              ))}
            </div>
          )}

          {/* PREVIEW PDF */}

          {activeSurat?.status === SURAT_STATUS.APPROVED && (
            <LetterValidityNote surat={activeSurat} onReapply={reapply} />
          )}
          {producesLetter(activeSurat) ? (
            <SuratPreview
              suratId={activeSurat?.id}
              status={activeSurat?.status}
              isExpired={activeSurat?.is_expired === true}
            />
          ) : (
            // Layanan pendataan (mis. CPMI): tidak ada surat untuk dipratinjau.
            <p className="sid-info">{DATA_ONLY_RESULT_NOTE}</p>
          )}
        </>
      )}
    </div>
  )
}
