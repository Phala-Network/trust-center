'use client'

import {debounce} from 'es-toolkit'
import {Loader2, Search, X} from 'lucide-react'
import {parseAsArrayOf, parseAsString, useQueryStates} from 'nuqs'
import {useEffect, useMemo, useRef, useState, useTransition} from 'react'

import {Button} from '@/components/ui/button'
import {Checkbox} from '@/components/ui/checkbox'
import {Input} from '@/components/ui/input'
import {useDstackVersions} from '@/lib/queries'

interface AppFiltersProps {
  username?: string
  isFetching?: boolean
}

export function AppFilters({
  username,
  isFetching = false,
}: AppFiltersProps = {}) {
  const [, startTransition] = useTransition()
  const inputRef = useRef<HTMLInputElement>(null)
  const [isFocused, setIsFocused] = useState(false)

  const [{keyword, dstackVersions: selectedVersions}, setQuery] =
    useQueryStates(
      {
        keyword: parseAsString.withDefault(''),
        dstackVersions: parseAsArrayOf(parseAsString).withDefault([]),
      },
      {
        startTransition,
      },
    )

  const {data: dstackVersions = []} = useDstackVersions({
    keyword,
    username,
  })

  const [searchValue, setSearchValue] = useState(keyword)
  const [syncedKeyword, setSyncedKeyword] = useState(keyword)

  if (keyword !== syncedKeyword) {
    setSyncedKeyword(keyword)
    setSearchValue(keyword)
  }

  const debouncedSetQuery = useMemo(
    () =>
      debounce((value: string) => {
        setQuery({keyword: value.trim() || null})
      }, 250),
    [setQuery],
  )

  useEffect(() => {
    return () => debouncedSetQuery.cancel()
  }, [debouncedSetQuery])

  const selectedVersionSet = useMemo(
    () => new Set(selectedVersions),
    [selectedVersions],
  )

  // Press "/" to focus search input when not typing in another field
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }
      e.preventDefault()
      requestAnimationFrame(() => {
        inputRef.current?.focus()
      })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const toggleVersion = (version: string) => {
    const newVersions = selectedVersions.includes(version)
      ? selectedVersions.filter((v) => v !== version)
      : [...selectedVersions, version]

    setQuery({dstackVersions: newVersions.length > 0 ? newVersions : null})
  }

  const clearVersions = () => {
    setQuery({dstackVersions: null})
  }

  const clearSearch = () => {
    debouncedSetQuery.cancel()
    setSearchValue('')
    setQuery({keyword: null})
  }

  const isDebouncing = searchValue.trim() !== keyword.trim()
  const showSpinner = isDebouncing || isFetching
  const hasActiveFilters =
    Boolean(keyword.trim()) || selectedVersions.length > 0

  return (
    <div className="w-full space-y-6">
      {/* Search and Clear All Row */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 max-w-xl">
          {showSpinner ? (
            <Loader2
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground"
            />
          ) : (
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
          )}
          <Input
            ref={inputRef}
            placeholder="Search by app name, ID, contract, or domain…"
            value={searchValue}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onChange={(e) => {
              const nextValue = e.target.value
              setSearchValue(nextValue)
              if (nextValue.trim() !== keyword.trim()) {
                debouncedSetQuery(nextValue)
              } else {
                debouncedSetQuery.cancel()
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                debouncedSetQuery.flush()
              } else if (e.key === 'Escape') {
                if (searchValue) {
                  clearSearch()
                } else {
                  inputRef.current?.blur()
                }
              }
            }}
            className="pl-10 pr-10"
          />
          {searchValue ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearSearch}
              className="absolute top-1/2 right-1 h-7 w-7 -translate-y-1/2 p-0 hover:bg-muted"
            >
              <X className="h-4 w-4" />
              <span className="sr-only">Clear search</span>
            </Button>
          ) : (
            !isFocused && (
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded-[4px] border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:inline-block"
              >
                /
              </kbd>
            )
          )}
        </div>
        {hasActiveFilters && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              clearSearch()
              clearVersions()
            }}
            className="whitespace-nowrap rounded-[4px]"
          >
            Clear all filters
          </Button>
        )}
      </div>

      {/* DStack Version Filters */}
      {dstackVersions.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium text-muted-foreground">
              dstack version
            </h3>
            {selectedVersions.length > 0 && (
              <span className="rounded-[4px] bg-muted px-2 py-0.5 font-mono text-xs uppercase tracking-wider text-muted-foreground">
                {selectedVersions.length} selected
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {dstackVersions.map((item) => (
              <label
                key={item.version}
                className="inline-flex cursor-pointer items-center gap-2 rounded-[4px] border border-border bg-card px-3 py-2 transition-colors hover:border-accent-foreground/20 hover:bg-accent has-[:checked]:border-primary-700 has-[:checked]:bg-primary/15 has-[:checked]:text-primary-900 dark:has-[:checked]:border-primary dark:has-[:checked]:text-primary"
              >
                <Checkbox
                  id={item.version}
                  checked={selectedVersionSet.has(item.version)}
                  onCheckedChange={() => toggleVersion(item.version)}
                  className="data-[state=checked]:border-primary data-[state=checked]:bg-primary"
                />
                <span className="text-sm font-medium">
                  {item.version.replace(/^(dstack-|v)/, '')}
                </span>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  ({item.count})
                </span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
